import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrackResponse } from "./portal/tracking-links";

// D15 minimum-necessary (164.502(b)): permanent regression guard for the
// public GET /api/track/:token response. That endpoint is intentionally
// unauthenticated and MUST never leak token/patient identity/office/order
// details — only a labeled status timeline. This test locks the exact
// output shape of buildTrackResponse (the pure function the handler uses
// to build that response) and asserts the handler actually goes through
// it, so a future change can't accidentally widen the payload.

const BANNED_KEYS = [
  "token",
  "patientFirstName",
  "patientLastName",
  "patientName",
  "phone",
  "officeId",
  "officeName",
  "jobId",
  "orderId",
  "trayNumber",
  "eta",
  "notes",
];

test("buildTrackResponse returns exactly { events, updatedAt } with minimal event shape", () => {
  const result = buildTrackResponse(
    [{ status: "received", label: "Received", at: "2026-01-01T00:00:00Z" }],
    "2026-01-02T00:00:00Z",
  );

  assert.deepEqual(Object.keys(result).sort(), ["events", "updatedAt"]);
  assert.equal(result.events.length, 1);
  for (const event of result.events) {
    assert.deepEqual(Object.keys(event).sort(), ["at", "label", "status"]);
  }

  const serialized = JSON.stringify(result);
  for (const key of BANNED_KEYS) {
    assert.ok(
      !serialized.includes(`"${key}"`),
      `buildTrackResponse output must not contain banned key "${key}"`,
    );
  }
});

test("buildTrackResponse drops any extra fields present on input events", () => {
  const dirtyEvent = {
    status: "received",
    label: "Received",
    at: "2026-01-01T00:00:00Z",
    // Fields below must never survive into the public response even if a
    // future caller accidentally passes a richer object (e.g. a raw DB row).
    patientName: "Jane Doe",
    phone: "555-0100",
    officeId: "office-123",
    jobId: "job-456",
    notes: "call before delivery",
  } as any;

  const result = buildTrackResponse([dirtyEvent], "2026-01-02T00:00:00Z");
  assert.deepEqual(Object.keys(result.events[0]).sort(), ["at", "label", "status"]);

  const serialized = JSON.stringify(result);
  for (const key of BANNED_KEYS) {
    assert.ok(
      !serialized.includes(`"${key}"`),
      `buildTrackResponse must strip banned key "${key}" from event input`,
    );
  }
});

test("the public GET /:token handler routes its success response through buildTrackResponse", () => {
  const source = readFileSync(new URL("./portal/tracking-links.ts", import.meta.url), "utf8");

  const routerStart = source.indexOf("export function createPublicTrackRouter");
  assert.ok(routerStart !== -1, "createPublicTrackRouter not found in tracking-links.ts");

  const handlerStart = source.indexOf('router.get("/:token"', routerStart);
  assert.ok(handlerStart !== -1, "GET /:token handler not found inside createPublicTrackRouter");

  // Isolate just the handler body (up to the next top-level `return router;`
  // that closes createPublicTrackRouter) so the assertions below can't be
  // satisfied by unrelated code elsewhere in the file.
  const routerEnd = source.indexOf("\n  return router;", handlerStart);
  assert.ok(routerEnd !== -1, "could not find end of createPublicTrackRouter");
  const handlerBody = source.slice(handlerStart, routerEnd);

  assert.ok(
    /res\.json\(\s*buildTrackResponse\(/.test(handlerBody),
    "GET /:token success response must call res.json(buildTrackResponse(...)) — " +
      "found handler body does not reference buildTrackResponse",
  );

  // Defense in depth: the success path must not spread a raw row or
  // reference obviously-PHI field names directly in the response body.
  // `officeId`/`jobId` are legitimately used internally in this handler
  // (e.g. link.officeId for the label lookup) — only forbid them inside
  // an object literal passed straight to res.json/res.send.
  const resJsonCalls = handlerBody.match(/res\.(json|send)\(([\s\S]*?)\);/g) ?? [];
  for (const call of resJsonCalls) {
    for (const key of BANNED_KEYS) {
      assert.ok(
        !call.includes(key),
        `res.json/res.send call in GET /:token must not reference banned key "${key}": ${call}`,
      );
    }
  }
});

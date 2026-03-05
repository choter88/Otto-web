import assert from "node:assert/strict";
import { after, test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { createHash, randomBytes } from "crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db";
import {
  portalAccessRequests,
  portalAuditEvents,
  portalDesktopClaims,
  portalHosts,
  portalOfficeAdmins,
  portalOffices,
  portalUsers,
} from "@shared/schema";
import { createDesktopConsumeRouter, createPortalDesktopRouter } from "./desktop";
import { createLicensingRouter } from "./licensing";

type TestContext = {
  userId: string;
  officeId: string;
};

const createdContexts: TestContext[] = [];

let integrationEnabled = true;
let integrationSkipReason = "";

try {
  await db.execute(sql`select 1`);
} catch {
  integrationEnabled = false;
  integrationSkipReason = "DATABASE_URL is missing or not reachable for integration tests";
}

function integrationTest(name: string, fn: () => Promise<void>) {
  if (integrationEnabled) {
    return test(name, fn);
  }
  return test(name, { skip: integrationSkipReason }, fn);
}

function normalizeClaimCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function randomToken(length = 12) {
  return randomBytes(length).toString("hex");
}

function randomClaimCode(): string {
  const raw = randomBytes(10).toString("hex").toUpperCase().slice(0, 20);
  const groups = raw.match(/.{1,4}/g) || [];
  return groups.join("-");
}

async function createPortalTestContext(): Promise<TestContext> {
  const email = `desktop-claims-${randomToken(8)}@otto.test`;
  const [user] = await db
    .insert(portalUsers)
    .values({
      email,
      passwordHash: "test-hash",
    })
    .returning({ id: portalUsers.id });

  const [office] = await db
    .insert(portalOffices)
    .values({
      name: `Test Optical ${randomToken(4)}`,
      address: "100 Main St, Austin, TX 78701",
      phone: "(512) 555-0100",
      email: `office-${randomToken(4)}@otto.test`,
      status: "ACTIVE",
    })
    .returning({ id: portalOffices.id });

  await db.insert(portalOfficeAdmins).values({
    officeId: office.id,
    userId: user.id,
    role: "owner",
  });

  const context = { userId: user.id, officeId: office.id };
  createdContexts.push(context);
  return context;
}

async function cleanupContext(context: TestContext) {
  await db.delete(portalAuditEvents).where(eq(portalAuditEvents.officeId, context.officeId));
  await db.delete(portalDesktopClaims).where(eq(portalDesktopClaims.officeId, context.officeId));
  await db.delete(portalHosts).where(eq(portalHosts.officeId, context.officeId));
  await db.delete(portalOfficeAdmins).where(eq(portalOfficeAdmins.officeId, context.officeId));
  await db.delete(portalOffices).where(eq(portalOffices.id, context.officeId));
  await db.delete(portalAccessRequests).where(eq(portalAccessRequests.userId, context.userId));
  await db.delete(portalUsers).where(eq(portalUsers.id, context.userId));
}

async function startDesktopApiServer(userId: string) {
  const app = express();
  app.use(express.json());

  app.use(
    "/portal/api/desktop",
    (req: any, _res, next) => {
      req.session = { portalUserId: userId };
      next();
    },
    createPortalDesktopRouter(),
  );

  app.use("/api/desktop", createDesktopConsumeRouter());
  app.use("/license/v1", createLicensingRouter());

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

async function postJson(baseUrl: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assertConsumeSuccessShape(payload: any) {
  assert.equal(payload.ok, true);
  assert.equal(typeof payload.hostToken, "string");
  assert.equal(typeof payload.serverTime, "number");
  assert.equal(typeof payload.nextCheckinDueAt, "number");
  assert.equal(payload.nextCheckinDueAt > payload.serverTime, true);
  assert.equal(["ACTIVE", "DISABLED"].includes(payload.status), true);
  assert.equal(typeof payload.office, "object");
  assert.equal(typeof payload.office.name, "string");
  assert.equal(typeof payload.office.address, "string");
  assert.equal(typeof payload.office.phone, "string");
  assert.equal(typeof payload.office.portalOfficeId, "string");
  assert.ok(payload.portalUser === null || typeof payload.portalUser.email === "string");
  assert.deepEqual(Object.keys(payload).sort(), ["hostToken", "nextCheckinDueAt", "office", "ok", "portalUser", "serverTime", "status"]);
  assert.equal("patient" in payload, false);
}

function assertConsumeError(
  response: { status: number; data: any },
  expectedStatus: number,
  expectedCode: "CLAIM_INVALID" | "CLAIM_EXPIRED" | "CLAIM_USED" | "CLAIM_NOT_FOUND" | "HOST_ALREADY_ACTIVATED" | "RATE_LIMITED" | "REQUEST_FAILED",
) {
  assert.equal(response.status, expectedStatus);
  assert.equal(response.data.code, expectedCode);
  assert.equal(response.data.errorCode, expectedCode);
  assert.equal(typeof response.data.error, "string");
  assert.equal(typeof response.data.message, "string");
}

function assertValidateSuccessShape(payload: any) {
  assert.equal(payload.valid, true);
  assert.equal(typeof payload.claimCode, "string");
  assert.equal(typeof payload.expiresAt, "string");
  assert.equal(typeof payload.office, "object");
  assert.equal(typeof payload.office.name, "string");
  assert.equal(typeof payload.office.address, "string");
  assert.equal(typeof payload.office.phone, "string");
  assert.equal(typeof payload.office.portalOfficeId, "string");
  assert.ok(payload.portalUser === null || typeof payload.portalUser.email === "string");
  assert.deepEqual(Object.keys(payload).sort(), ["claimCode", "expiresAt", "office", "portalUser", "valid"]);
}

function assertValidateError(
  response: { status: number; data: any },
  expectedStatus: number,
  expectedError: "CLAIM_EXPIRED" | "CLAIM_ALREADY_CONSUMED" | "CLAIM_NOT_FOUND" | "CLAIM_REVOKED" | "RATE_LIMITED",
) {
  assert.equal(response.status, expectedStatus);
  assert.equal(response.data.valid, false);
  assert.equal(response.data.error, expectedError);
  assert.equal(typeof response.data.message, "string");
}

after(async () => {
  for (const context of createdContexts.reverse()) {
    await cleanupContext(context);
  }
});

integrationTest("consume success shape matches contract for canonical and alias paths", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issueA = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issueA.status, 201);

    const verifyA = await postJson(server.baseUrl, "/portal/api/desktop/claims/verify", {
      claimCode: issueA.data.claimCode,
      hostFingerprint: `verify-fingerprint-${randomToken(4)}`,
    });
    assert.equal(verifyA.status, 200);

    const consumeCanonical = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: issueA.data.claimCode,
      installationId: `install-a-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-a-${randomToken(6)}`,
      appVersion: "1.0.0-test",
    });

    assert.equal(consumeCanonical.status, 200);
    assertConsumeSuccessShape(consumeCanonical.data);

    const issueB = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issueB.status, 201);

    const consumeAlias = await postJson(server.baseUrl, "/portal/api/desktop/claims/consume", {
      claimCode: issueB.data.claimCode,
      installationId: `install-b-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-b-${randomToken(6)}`,
      appVersion: "1.0.1-test",
    });

    assert.equal(consumeAlias.status, 200);
    assertConsumeSuccessShape(consumeAlias.data);

    const events = await db
      .select({ eventType: portalAuditEvents.eventType })
      .from(portalAuditEvents)
      .where(eq(portalAuditEvents.officeId, context.officeId));

    const eventTypes = events.map((event) => event.eventType);
    assert.equal(eventTypes.includes("claim_code_verified"), true);
    assert.equal(eventTypes.includes("claim_code_consumed"), true);
  } finally {
    await server.close();
  }
});

integrationTest("consumed code replay returns CLAIM_USED", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issue.status, 201);

    const payload = {
      claimCode: issue.data.claimCode,
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    };

    const firstConsume = await postJson(server.baseUrl, "/api/desktop/claims/consume", payload);
    assert.equal(firstConsume.status, 200);

    const replay = await postJson(server.baseUrl, "/api/desktop/claims/consume", payload);
    assertConsumeError(replay, 409, "CLAIM_USED");
  } finally {
    await server.close();
  }
});

integrationTest("expired claim returns CLAIM_EXPIRED and logs claim_code_expired", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const claimCode = randomClaimCode();
    const normalized = normalizeClaimCode(claimCode);

    await db.insert(portalDesktopClaims).values({
      officeId: context.officeId,
      tokenHash: sha256(normalized),
      tokenLast4: normalized.slice(-4),
      status: "issued",
      purpose: "host_setup",
      expiresAt: new Date(Date.now() - 60_000),
      createdByUserId: context.userId,
    });

    const expired = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode,
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    });

    assertConsumeError(expired, 410, "CLAIM_EXPIRED");

    const [expiredEvent] = await db
      .select({ id: portalAuditEvents.id })
      .from(portalAuditEvents)
      .where(and(eq(portalAuditEvents.officeId, context.officeId), eq(portalAuditEvents.eventType, "claim_code_expired")))
      .limit(1);

    assert.equal(Boolean(expiredEvent), true);
  } finally {
    await server.close();
  }
});

integrationTest("not found claim returns CLAIM_NOT_FOUND", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const missing = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: randomClaimCode(),
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    });

    assertConsumeError(missing, 404, "CLAIM_NOT_FOUND");
  } finally {
    await server.close();
  }
});

integrationTest("host already activated returns HOST_ALREADY_ACTIVATED", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issue.status, 201);

    await db.insert(portalHosts).values({
      officeId: context.officeId,
      installationId: `existing-install-${randomToken(4)}`,
      hostFingerprint256: `existing-host-${randomToken(6)}`,
      hostTokenHash: sha256(randomToken(16)),
      appVersion: "1.0.0-old",
      activatedAt: new Date(),
      lastCheckinAt: new Date(),
      lastSeenIp: "127.0.0.1",
    });

    const conflict = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: issue.data.claimCode,
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    });

    assertConsumeError(conflict, 409, "HOST_ALREADY_ACTIVATED");
  } finally {
    await server.close();
  }
});

integrationTest("rate limit path returns RATE_LIMITED", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const claimCode = randomClaimCode();
    const installationId = `install-rate-${randomToken(2)}`;
    const hostFingerprint256 = `host-rate-${randomToken(4)}`;

    let rateLimited: { status: number; data: any } | null = null;

    for (let i = 0; i < 40; i++) {
      const response = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
        claimCode,
        installationId,
        hostFingerprint256,
      });
      if (response.status === 429) {
        rateLimited = response;
        break;
      }
    }

    assert.notEqual(rateLimited, null);
    assertConsumeError(rateLimited!, 429, "RATE_LIMITED");
  } finally {
    await server.close();
  }
});

integrationTest("replace host revokes old host token immediately", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const oldHostToken = `old-host-token-${randomToken(8)}`;
    const oldInstallationId = `old-install-${randomToken(4)}`;
    const oldFingerprint = `old-fingerprint-${randomToken(6)}`;

    await db.insert(portalHosts).values({
      officeId: context.officeId,
      installationId: oldInstallationId,
      hostFingerprint256: oldFingerprint,
      hostTokenHash: sha256(oldHostToken),
      appVersion: "1.0.0-old",
      activatedAt: new Date(),
      lastCheckinAt: new Date(),
      lastSeenIp: "127.0.0.1",
    });

    const replace = await postJson(server.baseUrl, "/portal/api/desktop/host-replace", { officeId: context.officeId });
    assert.equal(replace.status, 201);

    const oldHostCheckin = await postJson(server.baseUrl, "/license/v1/checkin", {
      hostToken: oldHostToken,
      installationId: oldInstallationId,
      hostFingerprint256: oldFingerprint,
      appVersion: "1.0.1-old",
    });

    assert.equal(oldHostCheckin.status, 401);
    assert.equal(oldHostCheckin.data.code, "INVALID_HOST_TOKEN");

    const consumeNew = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: replace.data.claimCode,
      installationId: `new-install-${randomToken(4)}`,
      hostFingerprint256: `new-fingerprint-${randomToken(6)}`,
    });
    assert.equal(consumeNew.status, 200);

    const events = await db
      .select({ eventType: portalAuditEvents.eventType })
      .from(portalAuditEvents)
      .where(eq(portalAuditEvents.officeId, context.officeId));

    const eventTypes = events.map((event) => event.eventType);
    assert.equal(eventTypes.includes("host_replaced_started"), true);
    assert.equal(eventTypes.includes("host_replaced_completed"), true);
    assert.equal(eventTypes.includes("claim_code_consumed"), true);
    assert.equal(eventTypes.includes("claim_code_created"), true);
  } finally {
    await server.close();
  }
});

// ==================== validate endpoint tests ====================

integrationTest("validate returns success shape for valid claim", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issue.status, 201);

    const validate = await postJson(server.baseUrl, "/api/desktop/claims/validate", {
      claimCode: issue.data.claimCode,
    });

    assert.equal(validate.status, 200);
    assertValidateSuccessShape(validate.data);
    assert.equal(validate.data.claimCode, issue.data.claimCode);
    assert.equal(validate.data.office.portalOfficeId, context.officeId);

    const events = await db
      .select({ eventType: portalAuditEvents.eventType })
      .from(portalAuditEvents)
      .where(and(eq(portalAuditEvents.officeId, context.officeId), eq(portalAuditEvents.eventType, "claim_code_validated")));

    assert.equal(events.length >= 1, true);
  } finally {
    await server.close();
  }
});

integrationTest("validate does not mutate claim state", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issue.status, 201);

    // Validate multiple times
    for (let i = 0; i < 3; i++) {
      const validate = await postJson(server.baseUrl, "/api/desktop/claims/validate", {
        claimCode: issue.data.claimCode,
      });
      assert.equal(validate.status, 200);
      assert.equal(validate.data.valid, true);
    }

    // Claim should still be consumable after validations
    const consume = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: issue.data.claimCode,
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    });
    assert.equal(consume.status, 200);
    assertConsumeSuccessShape(consume.data);
  } finally {
    await server.close();
  }
});

integrationTest("validate returns CLAIM_NOT_FOUND for unknown code", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const validate = await postJson(server.baseUrl, "/api/desktop/claims/validate", {
      claimCode: randomClaimCode(),
    });

    assertValidateError(validate, 404, "CLAIM_NOT_FOUND");
  } finally {
    await server.close();
  }
});

integrationTest("validate returns CLAIM_ALREADY_CONSUMED for used code", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await postJson(server.baseUrl, "/portal/api/desktop/claims", { officeId: context.officeId });
    assert.equal(issue.status, 201);

    const consume = await postJson(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: issue.data.claimCode,
      installationId: `install-${randomToken(4)}`,
      hostFingerprint256: `host-fingerprint-${randomToken(6)}`,
    });
    assert.equal(consume.status, 200);

    const validate = await postJson(server.baseUrl, "/api/desktop/claims/validate", {
      claimCode: issue.data.claimCode,
    });

    assertValidateError(validate, 409, "CLAIM_ALREADY_CONSUMED");
  } finally {
    await server.close();
  }
});

integrationTest("validate returns CLAIM_EXPIRED for expired code", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const claimCode = randomClaimCode();
    const normalized = normalizeClaimCode(claimCode);

    await db.insert(portalDesktopClaims).values({
      officeId: context.officeId,
      tokenHash: sha256(normalized),
      tokenLast4: normalized.slice(-4),
      status: "issued",
      purpose: "host_setup",
      expiresAt: new Date(Date.now() - 60_000),
      createdByUserId: context.userId,
    });

    const validate = await postJson(server.baseUrl, "/api/desktop/claims/validate", {
      claimCode,
    });

    assertValidateError(validate, 410, "CLAIM_EXPIRED");
  } finally {
    await server.close();
  }
});

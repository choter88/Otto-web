import assert from "node:assert/strict";
import { after, test } from "node:test";
import express from "express";
import type { AddressInfo } from "node:net";
import { createHash, randomBytes } from "crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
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
import { createPortalDesktopRouter } from "./desktop";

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

function hashClaimCode(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function randomToken(length = 12) {
  return randomBytes(length).toString("hex");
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

  await db.insert(portalAccessRequests).values({
    userId: user.id,
    email,
    status: "approved",
    reviewedAt: new Date(),
    reviewedByUserId: user.id,
  });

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
  app.use((req: any, _res, next) => {
    req.session = { portalUserId: userId };
    next();
  });
  app.use("/api/desktop", createPortalDesktopRouter());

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

async function jsonRequest(baseUrl: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

after(async () => {
  for (const context of createdContexts.reverse()) {
    await cleanupContext(context);
  }
});

integrationTest("claim lifecycle: issue -> verify -> consume once", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const issue = await jsonRequest(server.baseUrl, "/api/desktop/claims", {
      officeId: context.officeId,
    });

    assert.equal(issue.status, 201);
    assert.equal(typeof issue.data.claimCode, "string");
    assert.equal(issue.data.officeId, context.officeId);
    assert.equal(issue.data.singleUse, true);

    const claimCode = issue.data.claimCode as string;
    const hostFingerprint = `host-fingerprint-${randomToken(6)}`;

    const verify = await jsonRequest(server.baseUrl, "/api/desktop/claims/verify", {
      claimCode,
      hostFingerprint,
    });

    assert.equal(verify.status, 200);
    assert.equal(verify.data.office.id, context.officeId);
    assert.equal(typeof verify.data.license.readOnlyMode, "boolean");
    assert.equal("patient" in verify.data, false);

    const consume = await jsonRequest(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode,
      hostFingerprint,
      installationId: `installation-${randomToken(4)}`,
      appVersion: "1.0.0-test",
    });

    assert.equal(consume.status, 200);
    assert.equal(consume.data.office.id, context.officeId);
    assert.equal(typeof consume.data.hostToken, "string");

    const reuse = await jsonRequest(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode,
      hostFingerprint,
      installationId: `installation-${randomToken(4)}`,
    });

    assert.equal(reuse.status, 409);
    assert.equal(reuse.data.code, "CLAIM_CODE_USED");

    const [storedClaim] = await db
      .select()
      .from(portalDesktopClaims)
      .where(eq(portalDesktopClaims.officeId, context.officeId))
      .orderBy(desc(portalDesktopClaims.createdAt))
      .limit(1);

    assert.equal(storedClaim.status, "consumed");
    assert.equal(storedClaim.consumedByHostFingerprint, hostFingerprint);
  } finally {
    await server.close();
  }
});

integrationTest("expired claim code fails with actionable error", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    const rawClaim = "ABCD-EFGH-JKLM-NPQR-STUV";
    const normalized = normalizeClaimCode(rawClaim);

    await db.insert(portalDesktopClaims).values({
      officeId: context.officeId,
      tokenHash: hashClaimCode(normalized),
      tokenLast4: normalized.slice(-4),
      status: "issued",
      purpose: "host_setup",
      expiresAt: new Date(Date.now() - 60_000),
      createdByUserId: context.userId,
    });

    const verify = await jsonRequest(server.baseUrl, "/api/desktop/claims/verify", {
      claimCode: rawClaim,
      hostFingerprint: `host-fingerprint-${randomToken(4)}`,
    });

    assert.equal(verify.status, 400);
    assert.equal(verify.data.code, "CLAIM_CODE_EXPIRED");
    assert.equal(verify.data.action, "GENERATE_NEW_CODE");
  } finally {
    await server.close();
  }
});

integrationTest("replace-host issues recovery claim and records audit events", async () => {
  const context = await createPortalTestContext();
  const server = await startDesktopApiServer(context.userId);

  try {
    await db.insert(portalHosts).values({
      officeId: context.officeId,
      installationId: `existing-installation-${randomToken(4)}`,
      hostFingerprint256: `existing-fingerprint-${randomToken(4)}`,
      hostTokenHash: hashClaimCode(randomToken(12)),
      appVersion: "1.0.0-old",
      activatedAt: new Date(),
      lastCheckinAt: new Date(),
      lastSeenIp: "127.0.0.1",
    });

    const replace = await jsonRequest(server.baseUrl, "/api/desktop/host-replace", {
      officeId: context.officeId,
    });

    assert.equal(replace.status, 201);
    assert.equal(typeof replace.data.claimCode, "string");
    assert.equal(replace.data.singleUse, true);

    const [officeAfterReplace] = await db
      .select()
      .from(portalOffices)
      .where(eq(portalOffices.id, context.officeId))
      .limit(1);

    assert.equal(officeAfterReplace.hostReplacementPending, true);
    assert.equal(Boolean(officeAfterReplace.hostReplacementStartedAt), true);

    const [activeHost] = await db
      .select({ id: portalHosts.id })
      .from(portalHosts)
      .where(and(eq(portalHosts.officeId, context.officeId), isNull(portalHosts.deactivatedAt)))
      .limit(1);
    assert.equal(activeHost, undefined);

    const consume = await jsonRequest(server.baseUrl, "/api/desktop/claims/consume", {
      claimCode: replace.data.claimCode,
      hostFingerprint: `replacement-fingerprint-${randomToken(4)}`,
      installationId: `replacement-installation-${randomToken(4)}`,
    });

    assert.equal(consume.status, 200);

    const events = await db
      .select({
        eventType: portalAuditEvents.eventType,
      })
      .from(portalAuditEvents)
      .where(eq(portalAuditEvents.officeId, context.officeId));

    const eventTypes = events.map((event) => event.eventType);
    assert.equal(eventTypes.includes("host_replaced_started"), true);
    assert.equal(eventTypes.includes("claim_code_created"), true);
    assert.equal(eventTypes.includes("claim_code_consumed"), true);
    assert.equal(eventTypes.includes("host_replaced_completed"), true);
  } finally {
    await server.close();
  }
});

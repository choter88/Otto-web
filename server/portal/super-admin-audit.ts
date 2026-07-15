// HIPAA 164.312(b) — audit controls. Every request that reaches the portal
// super-admin router is, by definition, a super_admin reading or writing
// data that belongs to some *other* office (cross-tenant access). This
// module builds the `portalAuditEvents` row for that access; the actual
// insert happens in server/portal/super-admin.ts so this file stays a pure,
// DB-free function that's cheap to unit test.
//
// The v1 admin surface (server/routes.ts, `/api/admin/*`, writing to the
// separate `admin_audit_logs` table) needs the exact same "which office is
// this cross-tenant request touching?" logic, so the path-parsing lives
// here as a shared export rather than being copy-pasted into routes.ts.

// Minimal request shape this module needs — deliberately looser than
// express's `Request` so tests can pass plain objects, while a real
// `Request` still satisfies it structurally.
export interface SuperAdminAuditableRequest {
  method: string;
  path: string;
  params?: Record<string, string | undefined>;
  query?: Record<string, unknown>;
  session?: { portalUserId?: string } | null;
}

export interface SuperAdminAuditEvent {
  eventType: "super_admin_access";
  officeId: string | null;
  actorUserId: string | null;
  metadata: {
    method: string;
    path: string;
    entity: string | null;
    entityId: string | null;
  };
}

// This is registered as `router.use(...)` (portal) / `app.use(...)` (v1)
// immediately after the admin-auth check, i.e. it runs BEFORE Express
// matches the specific route pattern (e.g. `/offices/:officeId`). That
// means `req.params` is still `{}` at this point — Express only populates
// params for the layer that actually matches, which hasn't happened yet.
// So the office id is parsed straight out of the URL path instead of
// trusting `req.params` (the portal builder below still consults params
// first, in case it's ever called from a context where they *are* already
// populated).
export function officeIdFromPath(path: string): string | null {
  const match = path.match(/^\/offices\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

// First non-empty path segment as a coarse "resource" label, e.g.
// "/offices/o5/extend-trial" -> "offices", "/overview" -> "overview".
function resourceFromPath(path: string): string | null {
  const [first] = path.split("/").filter(Boolean);
  return first ?? null;
}

function firstOfficeQueryParam(query: Record<string, unknown> | undefined): string | null {
  const raw = query?.officeId;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

export function buildSuperAdminAuditEvent(req: SuperAdminAuditableRequest): SuperAdminAuditEvent {
  const path = req.path ?? "";
  const params = req.params ?? {};

  const officeId =
    params.officeId ??
    officeIdFromPath(path) ??
    firstOfficeQueryParam(req.query) ??
    null;

  // Mirrors the officeId resolution above (including the query-param
  // fallback) so e.g. `/usage/trends?officeId=x` doesn't log a top-level
  // officeId of "x" while metadata.entityId is left null.
  const entityId =
    params.officeId ??
    params.id ??
    officeIdFromPath(path) ??
    firstOfficeQueryParam(req.query) ??
    null;

  return {
    eventType: "super_admin_access",
    officeId,
    actorUserId: req.session?.portalUserId ?? null,
    metadata: {
      method: req.method,
      path,
      entity: resourceFromPath(path),
      entityId,
    },
  };
}

// v1 (server/routes.ts) equivalent of buildSuperAdminAuditEvent above, for
// the `/api/admin/*` surface which writes to the separate `admin_audit_logs`
// table (targetType/targetId, no entity/entityId concept). `targetId` is
// deliberately left null here — a pure, sentinel-free result — rather than
// substituting the platform-wide sentinel inline; that substitution happens
// at the DB-write boundary in routes.ts, the same way it does for the
// (now-nullable) portalAuditEvents.officeId column.
export interface AdminAuditLogArgs {
  action: "super_admin_access";
  targetType: "office" | "platform";
  targetId: string | null;
  metadata: { method: string; path: string };
}

export function buildAdminAuditLogArgs(req: SuperAdminAuditableRequest): AdminAuditLogArgs {
  const path = req.path ?? "";
  const targetId = officeIdFromPath(path) ?? firstOfficeQueryParam(req.query) ?? null;

  return {
    action: "super_admin_access",
    targetType: targetId ? "office" : "platform",
    targetId,
    metadata: { method: req.method, path },
  };
}

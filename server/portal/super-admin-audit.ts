// HIPAA 164.312(b) — audit controls. Every request that reaches the portal
// super-admin router is, by definition, a super_admin reading or writing
// data that belongs to some *other* office (cross-tenant access). This
// module builds the `portalAuditEvents` row for that access; the actual
// insert happens in server/portal/super-admin.ts so this file stays a pure,
// DB-free function that's cheap to unit test.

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

// This is registered as `router.use(...)` immediately after
// `router.use(requireSuperAdmin)`, i.e. it runs BEFORE Express matches the
// specific route pattern (e.g. `/offices/:officeId`). That means
// `req.params` is still `{}` at this point — Express only populates params
// for the layer that actually matches, which hasn't happened yet. So the
// office id is parsed straight out of the URL path instead of trusting
// `req.params` (params are still consulted first, in case this is ever
// called from a context where they *are* already populated).
function officeIdFromPath(path: string): string | null {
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

  const entityId = params.officeId ?? params.id ?? officeIdFromPath(path) ?? null;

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

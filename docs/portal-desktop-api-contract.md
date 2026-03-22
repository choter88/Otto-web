# Portal ↔ Desktop API Contract

This is the canonical reference for all API endpoints the desktop app uses to communicate with the Otto Web Portal. The portal (otto-web) is the server; the desktop app (otto-job-tracker) is the client.

Base URL: `https://ottojobtracker.com` (configurable via `OTTO_LICENSE_BASE_URL` on desktop).

---

## Authentication Patterns

| Pattern | Used by | Mechanism |
|---------|---------|-----------|
| **Portal credentials** | `desktop-token` | Email + password in request body |
| **Desktop token** | `issue-and-consume` | Short-lived HMAC-SHA256 token in `Authorization: Bearer <token>` header. 15-min TTL. |
| **Host token** | `checkin`, `invite-code`, `invite-code/regenerate` | Long-lived token in request body (NOT a header). SHA-256 hashed server-side. |
| **None** | `invite-codes/validate` | Public endpoint, rate-limited by IP |

---

## Endpoints

### POST `/portal/api/auth/desktop-token`

Sign in with portal credentials to get a short-lived token for desktop activation.

**Auth:** None (credentials in body)

**Request body:**
```json
{
  "email": "string",
  "password": "string"
}
```

**Success response (200):**
```json
{
  "token": "string (HMAC-SHA256, 15-min TTL)",
  "expiresAt": "number (unix ms)",
  "user": {
    "firstName": "string",
    "lastName": "string",
    "email": "string"
  },
  "offices": [
    {
      "officeId": "string (UUID)",
      "officeName": "string",
      "role": "owner | admin",
      "address": "string | null",
      "phone": "string | null",
      "email": "string | null",
      "subscriptionStatus": "trialing | active | past_due | canceled | unpaid",
      "host": "{ id, installationId, activatedAt, lastCheckinAt } | null"
    }
  ]
}
```

**Error responses:**
- `401` — Invalid email or password
- `403` — Account pending approval
- `429` — Rate limited (5 per 15 min per email)

**Notes:**
- Desktop should hold the token in memory only (never persist to disk)
- The `offices` array includes subscription status and active host info to help the UI decide which office to activate

---

### POST `/portal/api/desktop/claims/issue-and-consume`

Activate a Host computer for an office. Combines claim issuance and consumption in one atomic operation.

**Auth:** `Authorization: Bearer <desktop-token>`

**Request body:**
```json
{
  "officeId": "string (UUID)",
  "installationId": "string (min 3 chars)",
  "hostFingerprint256": "string (min 8 chars, TLS cert SHA-256 hex)",
  "appVersion": "string (optional, max 64 chars)",
  "idempotencyKey": "string (optional, max 128 chars — recommended for crash safety)"
}
```

**Success response (200):**
```json
{
  "ok": true,
  "hostToken": "string (48 random bytes, base64url — store securely)",
  "serverTime": "number (unix ms)",
  "nextCheckinDueAt": "number (unix ms, 7 days from serverTime)",
  "status": "ACTIVE | DISABLED",
  "office": {
    "name": "string",
    "address": "string | null",
    "phone": "string | null",
    "email": "string | null",
    "portalOfficeId": "string (UUID)"
  },
  "portalUser": {
    "email": "string",
    "firstName": "string | null",
    "lastName": "string | null"
  }
}
```

**Error responses:**
- `401` — Invalid or expired desktop token
- `402` — Subscription required (office not active or trialing)
- `404` — Office not found
- `429` — Rate limited (5 per 15 min per IP)

**Idempotency:**
- If `idempotencyKey` is provided and the portal has a cached response (1-hour TTL), the cached response is returned without re-executing the activation.
- If an active host already exists for the office, it is automatically deactivated before creating the new one (handles crash-before-persist scenarios).
- Desktop should generate a random key, persist it locally before calling, then include it in the request.

---

### POST `/license/v1/checkin`

Periodic heartbeat from an activated Host. Reports connection info and receives license status.

**Auth:** `hostToken` in request body (NOT in Authorization header)

**Request body:**
```json
{
  "hostToken": "string (min 1 char)",
  "installationId": "string (min 1 char)",
  "hostFingerprint256": "string (min 1 char)",
  "appVersion": "string (optional)",
  "localAddresses": ["string (optional, e.g. 'https://192.168.1.5:5150')"],
  "pairingCode": "string (optional, max 32 chars, derived from TLS fingerprint)",
  "tlsFingerprint256": "string (optional, max 255 chars)"
}
```

**Success response (200):**
```json
{
  "serverTime": "number (unix ms)",
  "nextCheckinDueAt": "number (unix ms, 7 days from serverTime)",
  "status": "ACTIVE | DISABLED | GRACE",
  "currentInviteCodeLast4": "string | null",
  "currentPeriodEnd": "number | null (unix ms — Stripe subscription period end)"
}
```

**Error responses:**
- `401` — Invalid or deactivated host token, or host identity mismatch
- `400` — Office not found
- `429` — Rate limited (30 per min per hostToken prefix + IP)

**Notes:**
- `hostToken` is compared using constant-time comparison (timing attack safe)
- `installationId` and `hostFingerprint256` must match the activated host record
- `localAddresses`, `pairingCode`, and `tlsFingerprint256` are stored for client discovery via the portal
- Lazy grace period enforcement: if subscription is past_due and grace expired, office is disabled during check-in
- `currentPeriodEnd` is the Stripe subscription billing cycle end — desktop uses this for 3-day subscription grace enforcement
- All responses include `Cache-Control: no-store`

---

### POST `/license/v1/activate`

Activate a Host using a long-lived activation code (legacy flow; `issue-and-consume` is preferred).

**Auth:** None (activation code in body)

**Request body:**
```json
{
  "activationCode": "string (XXXX-XXXX-XXXX-XXXX format)",
  "installationId": "string",
  "hostFingerprint256": "string",
  "appVersion": "string (optional)"
}
```

**Success response (200):**
```json
{
  "hostToken": "string",
  "serverTime": "number (unix ms)",
  "nextCheckinDueAt": "number (unix ms)",
  "status": "ACTIVE | DISABLED",
  "currentPeriodEnd": "number | null (unix ms)"
}
```

**Error responses:**
- `400` — Invalid activation code or office disabled
- `409` — Another host already activated (different installationId/fingerprint)
- `429` — Rate limited (10 per min per installationId + IP)

**Notes:**
- Same installationId + fingerprint re-activating gets a new token (old one invalidated)
- Different installationId gets 409 — admin must use "Replace Host" in portal first

---

### POST `/license/v1/invite-code`

Get or create a Client pairing invite code for the Host's office.

**Auth:** `hostToken` in request body

**Request body:**
```json
{
  "hostToken": "string"
}
```

**Success response (200):**
```json
{
  "inviteCode": "string (6-digit numeric)",
  "expiresAt": "string (ISO 8601, 30 days from creation)"
}
```

**Error responses:**
- `401` — Invalid host token
- `429` — Rate limited (20 per min)

**Notes:**
- Always generates a fresh code (previous active code is revoked)
- Code is SHA-256 hashed in the database; plaintext cannot be recovered
- Max 999 uses per code

---

### POST `/license/v1/invite-code/regenerate`

Revoke all active invite codes and create a new one.

**Auth:** `hostToken` in request body

**Request/response:** Same as `/license/v1/invite-code`

**Error responses:** Same as `/license/v1/invite-code`

**Rate limit:** 10 per min

---

### POST `/portal/api/invite-codes/validate`

Client validates an invite code during setup to discover the Host office.

**Auth:** None (public, rate-limited)

**Request body:**
```json
{
  "inviteCode": "string (min 1 char)",
  "installationId": "string (min 1 char)"
}
```

**Success response (200):**
```json
{
  "valid": true,
  "officeName": "string",
  "officeId": "string (UUID)"
}
```

**Invalid code response (200):**
```json
{
  "valid": false,
  "officeName": null,
  "officeId": null
}
```

**Notes:**
- Returns `valid: false` (not an error) for: code not found, revoked, expired, max uses reached, office subscription inactive
- Validation does NOT increment `usedCount` — consumption happens during actual client registration
- Rate limited by IP

---

## Desktop Check-in Schedule

| Parameter | Value |
|-----------|-------|
| First check-in | 10 seconds after server startup |
| Scheduler interval | Every 60 minutes |
| Attempt throttle | Skip if last attempt < 15 minutes ago |
| Success throttle | Skip if last success < 4 hours ago |
| Check-in interval (portal) | 7 days (`nextCheckinDueAt`) |
| License cache TTL (write-gate) | 24 hours |

## Grace Period Logic (Desktop)

| Condition | Mode | Write Allowed |
|-----------|------|---------------|
| No hostToken, < 7 days since first run | GRACE | Yes |
| No hostToken, > 7 days since first run | READ_ONLY | No |
| Check-in overdue < 7 days | GRACE | Yes |
| Check-in overdue > 7 days | READ_ONLY | No |
| `currentPeriodEnd` passed, < 3 days ago | GRACE | Yes |
| `currentPeriodEnd` passed, > 3 days ago | READ_ONLY | No |
| Token rejected (401) | INVALID | No |
| Office status DISABLED | DISABLED | No |

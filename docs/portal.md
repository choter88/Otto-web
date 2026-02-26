# Otto Portal — Licensing & Office Management

The Otto Portal is a cleanly separated licensing and office management system for the Otto desktop application. It handles office activation, host management, and licensing — without storing or displaying any patient/PHI data.

---

## Architecture

### Separation from PHI App
- **Backend**: All portal code lives under `server/portal/*`
- **Frontend**: All portal UI code lives under `client/src/portal/*`
- **Routes**:
  - Portal UI API: `/portal/api/*` (session-authenticated)
  - Licensing API: `/license/v1/*` (stateless, no sessions)
  - Frontend: `/portal/*`

### Data Model
Portal uses its own tables, completely separate from the PHI app:
- `portal_users` — Portal admin accounts (email + password)
- `portal_access_requests` — Manual approval queue for new portal accounts
- `portal_offices` — Office records with ACTIVE/DISABLED status and optional email
- `portal_office_admins` — Links users to offices (owner/admin roles)
- `portal_activation_codes` — Long-lived activation codes (one per office)
- `portal_hosts` — Desktop Host installations with hashed host tokens

---

## Manual Portal Access Approval

- New signups create a portal access request first.
- Users cannot sign in until the request is approved.
- Approvers are:
  - Emails listed in `PORTAL_APPROVER_EMAILS` (comma-separated)
  - The bootstrap portal user (oldest account)
  - Existing owner/admin office accounts
- Legacy office admins without request records are treated as approved for backward compatibility.

---

## Licensing Model

### Flow
1. Office admin creates an office in the Portal → gets an activation code
2. Desktop Host enters the activation code → calls `POST /license/v1/activate`
3. Server validates code, creates host record, returns a `hostToken`
4. Desktop Host stores `hostToken` securely on disk and uses it for all future check-ins
5. Desktop Host calls `POST /license/v1/checkin` periodically (at least every 7 days)

### Key Design Decisions
- **Activation code is long-lived** — not rotated unless the owner manually regenerates it
- **Host token for check-ins** — after activation, the desktop app uses the hostToken (not the activation code) for check-ins
- **One host per office** — if a different host tries to activate, it gets a 409 error. Admin must "Replace Host" in the portal first
- **7-day check-in interval** — host must check in at least once every 7 days. If not, the desktop app should go read-only (enforced client-side)
- **Token rotation on re-activate** — re-activating the same host (same installationId + fingerprint) issues a new hostToken and invalidates the old one
- **Stateless licensing endpoints** — no sessions/cookies on `/license/v1/*`
- **Cache-Control: no-store** — all licensing responses include this header to prevent caching

### Security
- Host tokens are hashed (SHA-256) before storage — plaintext tokens are never persisted
- Token comparison uses constant-time comparison (timing-safe) to prevent timing attacks
- Activation codes use a restricted alphabet (no confusable characters like 0/O, 1/I/L)
- Password hashing uses scrypt (same as PHI app)
- Portal sessions use separate cookie name (`portal.sid`) scoped to `/portal` path
- Licensing endpoints are fully stateless (no cookies/sessions)
- Request body logging is suppressed for `/license/v1/*` endpoints

---

## Activation Code Format

Codes follow the format `XXXX-XXXX-XXXX-XXXX` where each character is drawn from:

```
A B C D E F G H J K L M N P Q R S T U V W X Y Z 2 3 4 5 6 7 8 9
```

Excluded characters (to avoid confusion): `0` (zero), `O` (oh), `1` (one), `I` (eye), `L` (ell).

**Examples:** `M3CS-C9QE-KSZE-7XF6`, `4GE5-Q553-63EG-VRA4`

The server accepts activation codes **case-insensitively** — `m3cs-c9qe-ksze-7xf6` works the same as `M3CS-C9QE-KSZE-7XF6`.

Legacy codes (generated before the format change) are also still accepted.

---

## Desktop App Integration Guide

### Prerequisites
Your desktop application needs to provide:
- **`installationId`** — A stable, unique identifier for this installation (e.g., a UUID generated on first launch and persisted to disk). Must not change across app restarts.
- **`hostFingerprint256`** — A fingerprint of the host machine (e.g., SHA-256 of hardware identifiers). The server treats this as an opaque string — any format is accepted (hex, base64, with/without colons).
- **`appVersion`** — (optional) Your app's version string for tracking purposes.

### Step 1: Activation

When the user enters their activation code in your app, call:

```
POST https://hello-otto.replit.app/license/v1/activate
Content-Type: application/json

{
  "activationCode": "M3CS-C9QE-KSZE-7XF6",
  "installationId": "550e8400-e29b-41d4-a716-446655440000",
  "hostFingerprint256": "a1:b2:c3:d4:...",
  "appVersion": "1.2.0"
}
```

**Success (200):**
```json
{
  "hostToken": "ZAdtUI4xeRHswpEV3o2KADVp15-29nu...",
  "serverTime": 1770527913232,
  "nextCheckinDueAt": 1771132713232,
  "status": "ACTIVE"
}
```

**What to do on success:**
1. Store `hostToken` securely on disk (e.g., OS keychain, encrypted file). This is your ongoing credential.
2. Store `nextCheckinDueAt` — you must check in before this timestamp.
3. Note `status` — if `"ACTIVE"`, the license is valid.

### Step 2: Periodic Check-In

Call this endpoint at least once every 7 days (recommended: daily or on app launch):

```
POST https://hello-otto.replit.app/license/v1/checkin
Content-Type: application/json

{
  "hostToken": "ZAdtUI4xeRHswpEV3o2KADVp15-29nu...",
  "installationId": "550e8400-e29b-41d4-a716-446655440000",
  "hostFingerprint256": "a1:b2:c3:d4:...",
  "appVersion": "1.2.0"
}
```

**Success (200):**
```json
{
  "serverTime": 1770527914895,
  "nextCheckinDueAt": 1771132714895,
  "status": "ACTIVE"
}
```

**What to do on success:**
1. Update your stored `nextCheckinDueAt` with the new value.
2. Check `status`:
   - `"ACTIVE"` — License is valid, app runs normally.
   - `"DISABLED"` — Office has been disabled by an admin. Show a message to the user and switch to read-only mode.

### Step 3: Handling Errors

All error responses follow this format:
```json
{
  "error": "Human-readable description",
  "code": "MACHINE_READABLE_CODE"
}
```

#### Activation Errors

| HTTP | `code` | Meaning | Desktop App Action |
|------|--------|---------|-------------------|
| 400 | `INVALID_CODE` | Activation code not found | Show "Invalid activation code" to user |
| 400 | `OFFICE_DISABLED` | Office is disabled | Show "This office has been disabled by the administrator" |
| 400 | `VALIDATION_ERROR` | Missing/invalid fields | Check your request body format |
| 409 | `HOST_ALREADY_ACTIVATED` | Another computer is already activated for this office | Show "Another computer is already using this license. Ask your administrator to use 'Replace Host' in the portal." |
| 429 | `RATE_LIMITED` | Too many requests | Wait and retry after 60 seconds |

#### Check-In Errors

| HTTP | `code` | Meaning | Desktop App Action |
|------|--------|---------|-------------------|
| 401 | `INVALID_HOST_TOKEN` | Token is invalid or was rotated | Clear stored token, prompt user to re-activate |
| 401 | `HOST_MISMATCH` | installationId or fingerprint doesn't match | Clear stored token, prompt user to re-activate |
| 400 | `OFFICE_NOT_FOUND` | Office was deleted | Clear stored token, prompt user to contact admin |
| 400 | `VALIDATION_ERROR` | Missing/invalid fields | Check your request body format |
| 429 | `RATE_LIMITED` | Too many requests | Wait and retry after 60 seconds |

### Step 4: Offline / Grace Period Behavior

The server does NOT enforce the check-in deadline — this is the desktop app's responsibility.

**Recommended client-side logic:**

```
on app launch:
  if (stored hostToken exists):
    try checkin:
      on success → update nextCheckinDueAt, run normally
      on 401    → clear token, show re-activation screen
      on network error → check grace period (see below)
  else:
    show activation screen

grace period check:
  if (now < nextCheckinDueAt):
    run normally (offline is fine within grace period)
  else if (now < nextCheckinDueAt + 3 days):
    run in read-only mode, show warning "Please connect to the internet"
  else:
    lock app, show "License check-in overdue. Please connect to the internet."
```

**Key points:**
- The 7-day interval is the primary window. `nextCheckinDueAt` tells you exactly when.
- Consider adding a 3-day "soft grace" period beyond `nextCheckinDueAt` where the app still works in read-only mode.
- After the grace period expires, lock the app until a successful check-in.
- Always attempt a check-in on app launch if online.

### Step 5: Re-Activation (Token Rotation)

If the same host (same `installationId` + `hostFingerprint256`) calls `/activate` again:
- The server issues a **new** `hostToken` and invalidates the old one.
- This is intentional — it allows recovery if the token is lost or corrupted.
- The old token will return `INVALID_HOST_TOKEN` on check-in.

**Important:** After re-activation, immediately update your stored `hostToken` with the new value.

---

## Portal UI API Reference (`/portal/api/*`)

All endpoints require session authentication (cookie-based, `portal.sid`).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/portal/api/auth/signup` | Create portal account `{ email, password }` |
| POST | `/portal/api/auth/login` | Sign in `{ email, password }` |
| POST | `/portal/api/auth/logout` | Sign out |
| GET | `/portal/api/auth/session` | Check current session |
| GET | `/portal/api/auth/access-requests` | List pending access requests (approvers only) |
| POST | `/portal/api/auth/access-requests/:id/approve` | Approve a pending access request (approvers only) |
| POST | `/portal/api/offices` | Create office `{ name, address, phone, email? }` |
| GET | `/portal/api/offices` | List user's offices |
| GET | `/portal/api/offices/:id` | Get office details + activation code + host status + admins |
| POST | `/portal/api/offices/:id/toggle-status` | Toggle ACTIVE/DISABLED |
| POST | `/portal/api/offices/:id/replace-host` | Deactivate current host |
| POST | `/portal/api/offices/:id/regenerate-code` | Generate new activation code (owner only) |
| POST | `/portal/api/offices/:id/admins` | Add admin by email `{ email }` (owner only) |
| DELETE | `/portal/api/offices/:id/admins/:adminId` | Remove admin (owner only) |
| POST | `/portal/api/desktop/claims` | Issue single-use Host claim code `{ officeId }` |
| POST | `/portal/api/desktop/claims/verify` | Validate claim code for desktop `{ claimCode, hostFingerprint }` |
| POST | `/portal/api/desktop/claims/consume` | Atomically consume claim + bind host `{ claimCode, installationId, hostFingerprint256, appVersion? }` |
| POST | `/api/desktop/claims/consume` | Canonical desktop consume endpoint (same behavior as portal alias) |
| POST | `/portal/api/desktop/host-replace` | Start Replace Host flow and issue recovery claim code `{ officeId }` |
| GET | `/portal/api/desktop/history/:officeId` | Activation/claim audit history for office |

---

## Desktop Claim Consume Contract

Endpoint:
- Canonical desktop path: `POST /api/desktop/claims/consume`
- Temporary alias path: `POST /portal/api/desktop/claims/consume`

Request:

```json
{
  "claimCode": "ABCD-EFGH-JKLM-NPQR-STUV",
  "installationId": "550e8400-e29b-41d4-a716-446655440000",
  "hostFingerprint256": "a1:b2:c3:d4:...",
  "appVersion": "1.2.0"
}
```

### Success (200)

Preferred payload shape:

```json
{
  "ok": true,
  "hostToken": "M6kWb4r9Gm...",
  "serverTime": 1772525892000,
  "nextCheckinDueAt": 1773130692000,
  "status": "ACTIVE"
}
```

Notes:
- `hostToken`, `serverTime`, and `nextCheckinDueAt` are always returned on success.
- `status` is `"ACTIVE"` unless the office is explicitly disabled (`"DISABLED"`).
- Response is non-PHI only.

### Error Contract

All errors return:

```json
{
  "error": "Human-readable message",
  "message": "Human-readable message",
  "code": "MACHINE_CODE",
  "errorCode": "MACHINE_CODE"
}
```

Stable `code` values used by claim consume:
- `CLAIM_INVALID` (400)
- `CLAIM_NOT_FOUND` (404)
- `CLAIM_USED` (409)
- `CLAIM_EXPIRED` (410)
- `HOST_ALREADY_ACTIVATED` (409)
- `RATE_LIMITED` (429)
- `REQUEST_FAILED` (500 fallback)

Example expired claim response:

```json
{
  "error": "This claim code has expired. Generate a new code in the portal.",
  "message": "This claim code has expired. Generate a new code in the portal.",
  "code": "CLAIM_EXPIRED",
  "errorCode": "CLAIM_EXPIRED"
}
```

---

## Get Otto Desktop (Portal)

For an end-user-friendly install/activation flow, the Portal includes an authenticated page at:

- `/portal/get-desktop`

New-user onboarding path:
- `POST /portal/api/auth/signup` now routes users to `/portal/dashboard?onboarding=signup`
- First office creation in that onboarding flow redirects directly to `/portal/get-desktop?officeId=<id>`
- Dashboard includes persistent "Get Otto Desktop" entry points so users can always return to this flow

It provides:
- OS-aware installer download (Mac Apple Silicon, Mac Intel, Windows x64)
- Claim-first Host computer onboarding (generate single-use Host claim code in portal, then consume in desktop setup)
- Replace Host recovery claim code flow with activation history
- Two post-download onboarding pages:
  - `/portal/get-desktop/install-setup`
  - `/portal/get-desktop/update-recover`

Transition note:
- Legacy Activation Code via `/license/v1/activate` remains supported during migration, but new onboarding should use claim-first setup (`/api/desktop/claims/consume`).

Stable installer URL structure:
- `/downloads/otto/otto-tracker-mac-arm64.dmg`
- `/downloads/otto/otto-tracker-mac-x64.dmg`
- `/downloads/otto/otto-tracker-win-x64.exe`

---

## Licensing API Reference (`/license/v1/*`)

Stateless JSON endpoints. No sessions or cookies. All responses include `Cache-Control: no-store`.

### POST `/license/v1/activate`

```json
// Request
{
  "activationCode": "M3CS-C9QE-KSZE-7XF6",
  "installationId": "string (stable unique ID for this installation)",
  "hostFingerprint256": "string (machine fingerprint, any format)",
  "appVersion": "string (optional)"
}

// Success 200
{
  "hostToken": "string (store this securely!)",
  "serverTime": 1770527913232,
  "nextCheckinDueAt": 1771132713232,
  "status": "ACTIVE"
}

// Error 409 — another host already activated
{
  "error": "Another Host is already activated for this office...",
  "code": "HOST_ALREADY_ACTIVATED"
}
```

### POST `/license/v1/checkin`

```json
// Request
{
  "hostToken": "string (from activation)",
  "installationId": "string (must match activation)",
  "hostFingerprint256": "string (must match activation)",
  "appVersion": "string (optional)"
}

// Success 200
{
  "serverTime": 1770527914895,
  "nextCheckinDueAt": 1771132714895,
  "status": "ACTIVE"
}

// Error 401 — invalid or rotated token
{
  "error": "Invalid or deactivated host token",
  "code": "INVALID_HOST_TOKEN"
}
```

---

## Rate Limiting

Licensing endpoints are rate-limited per IP:
- `/license/v1/activate`: 10 requests per minute per installationId + IP
- `/license/v1/checkin`: 30 requests per minute per hostToken prefix + IP

---

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `SESSION_SECRET` | Yes | Secret for portal session cookies |
| `OTTO_DESKTOP_DOWNLOADS_BASE_URL` | Yes (for downloads) | Base URL for desktop installer binaries served via stable `/downloads/otto/*` links |

---

## Multi-Admin Support

- Each office has one **owner** (the user who created it) and can have multiple **admins**.
- Owners can add admins by email (the target user must have a portal account first).
- Owners can remove admins. The owner themselves cannot be removed.
- Both owners and admins can view office details, toggle status, and replace hosts.
- Only owners can regenerate activation codes and manage admins.

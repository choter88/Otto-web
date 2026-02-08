# Otto Portal

The Otto Portal is a cleanly separated licensing and office management system for the Otto desktop application. It handles office activation, host management, and licensing — without storing or displaying any patient/PHI data.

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
- `portal_offices` — Office records with ACTIVE/DISABLED status
- `portal_office_admins` — Links users to offices (owner/admin roles)
- `portal_activation_codes` — Long-lived activation codes (one per office)
- `portal_hosts` — Desktop Host installations with host tokens

## Licensing Model

### Flow
1. Office admin creates an office in the Portal → gets an activation code
2. Desktop Host enters the activation code → calls `POST /license/v1/activate`
3. Server validates code, creates host record, returns a `hostToken`
4. Desktop Host stores `hostToken` locally and uses it for all future check-ins
5. Desktop Host calls `POST /license/v1/checkin` periodically (at least every 7 days)

### Key Design Decisions
- **Activation code is long-lived** — not rotated. Used once to activate.
- **Host token for check-ins** — after activation, the desktop app uses the hostToken (not the activation code) for check-ins
- **One host per office** — if a different host tries to activate, it gets a 409 error. Admin must "Replace Host" in the portal first.
- **7-day grace period** — host must check in at least once every 7 days. If not, the desktop app should go read-only (enforced client-side).
- **Stateless licensing endpoints** — no sessions/cookies on `/license/v1/*`

## API Reference

### Portal UI API (`/portal/api/*`)

All require session authentication (cookie-based).

| Method | Path | Description |
|--------|------|-------------|
| POST | `/portal/api/auth/signup` | Create portal account |
| POST | `/portal/api/auth/login` | Sign in |
| POST | `/portal/api/auth/logout` | Sign out |
| GET | `/portal/api/auth/session` | Check current session |
| POST | `/portal/api/offices` | Create office |
| GET | `/portal/api/offices` | List user's offices |
| GET | `/portal/api/offices/:id` | Get office details + activation code + host status |
| POST | `/portal/api/offices/:id/toggle-status` | Toggle ACTIVE/DISABLED |
| POST | `/portal/api/offices/:id/replace-host` | Deactivate current host |

### Licensing API (`/license/v1/*`)

Stateless JSON endpoints. No sessions or cookies.

#### POST `/license/v1/activate`
```json
// Request
{
  "activationCode": "string",
  "installationId": "string",
  "hostFingerprint256": "string",
  "appVersion": "string (optional)"
}

// Success Response
{
  "ok": true,
  "officeId": "uuid",
  "officeName": "string",
  "status": "ACTIVE",
  "hostToken": "string (save this!)",
  "serverTime": 1234567890,
  "nextCheckinDueAt": 1234567890
}

// Error: Another host active
{
  "error": "Another Host is already activated...",
  "errorCode": "HOST_ALREADY_ACTIVATED"
}
```

#### POST `/license/v1/checkin`
```json
// Request
{
  "hostToken": "string",
  "installationId": "string",
  "hostFingerprint256": "string",
  "appVersion": "string (optional)"
}

// Success Response
{
  "ok": true,
  "status": "ACTIVE" | "DISABLED",
  "serverTime": 1234567890,
  "nextCheckinDueAt": 1234567890
}
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `SESSION_SECRET` | Yes | Secret for session cookies |

## Rate Limiting

Licensing endpoints are rate-limited:
- `/license/v1/activate`: 10 requests per minute per installationId + IP
- `/license/v1/checkin`: 30 requests per minute per hostToken prefix + IP

## Security

- Activation codes are never logged in plaintext
- Password hashing uses scrypt (same as PHI app)
- Portal sessions use separate cookie name (`portal.sid`) scoped to `/portal` path
- Licensing endpoints are fully stateless (no cookies/sessions)

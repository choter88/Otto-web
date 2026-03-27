-- Idempotency cache for desktop activation and claim endpoints.
-- Stores responses keyed by client-provided idempotency keys so
-- retried requests return the same response without re-executing.
CREATE TABLE IF NOT EXISTS portal_idempotency_cache (
  key VARCHAR(255) PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  expires_at TIMESTAMP NOT NULL
);

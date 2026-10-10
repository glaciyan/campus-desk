-- Accounts: every user owns a separate vault, stored as a signed hash chain
-- of encrypted entries. The server keeps only what it needs to authenticate
-- (a peppered hash of a password-derived auth key) and to verify writes (an
-- Ed25519 public key). The key bundle is encrypted client-side with a key
-- derived from the password; the server cannot open it.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  kdf_salt TEXT NOT NULL,
  kdf_iterations INTEGER NOT NULL,
  auth_verifier TEXT NOT NULL,
  key_bundle_iv TEXT NOT NULL,
  key_bundle_ciphertext TEXT NOT NULL,
  sign_public_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS vault_entries (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('delta', 'snapshot')),
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL,
  iv TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  sig TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, seq)
);
CREATE INDEX IF NOT EXISTS vault_entries_kind ON vault_entries(user_id, kind, seq);

-- Fixed-window counters for login/signup/write throttling.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

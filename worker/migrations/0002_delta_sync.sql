-- Delta sync: the vault row keeps the latest full encrypted snapshot plus a
-- revision counter, and edits stream through an append-only table of
-- individually encrypted deltas. The server never sees plaintext; it only
-- stores and replays ciphertext blobs.

ALTER TABLE vaults ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
ALTER TABLE vaults ADD COLUMN snapshot_iv TEXT;
ALTER TABLE vaults ADD COLUMN snapshot_ciphertext TEXT;
ALTER TABLE vaults ADD COLUMN snapshot_seq INTEGER;

CREATE TABLE IF NOT EXISTS vault_deltas (
  seq INTEGER PRIMARY KEY,
  iv TEXT NOT NULL,
  ciphertext TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- An existing full-vault row becomes the initial snapshot at revision 1.
UPDATE vaults
SET revision = 1,
    snapshot_iv = iv,
    snapshot_ciphertext = ciphertext,
    snapshot_seq = 1
WHERE snapshot_iv IS NULL;

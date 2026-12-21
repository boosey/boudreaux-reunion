BEGIN;
ALTER TABLE ballots ADD COLUMN IF NOT EXISTS household jsonb;
ALTER TABLE ballots ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE ballots DROP CONSTRAINT IF EXISTS ballots_party_size_check;
ALTER TABLE ballots ADD CONSTRAINT ballots_party_size_check CHECK (party_size BETWEEN 0 AND 50);
COMMIT;

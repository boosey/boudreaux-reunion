-- Ranked weekends and the family tree.
--
-- weekends now holds up to 3 picks in order of preference (top choice
-- first); favorite is kept equal to the top choice. Older ballots that
-- checked more weekends keep them until the person saves again.
--
-- members holds everyone a person responds for:
--   [{"name": "...", "email": "...", "phone": "...", "relation": "Son"}]
-- party_size and party_names are still filled in (1 + members, and the
-- members' names) so headcounts keep working.
ALTER TABLE ballots
  ADD COLUMN IF NOT EXISTS voter_phone text,
  ADD COLUMN IF NOT EXISTS connection text,
  ADD COLUMN IF NOT EXISTS members jsonb NOT NULL DEFAULT '[]'::jsonb;

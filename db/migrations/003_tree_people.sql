-- People loaded from a family-tree file (GEDCOM from Ancestry, RootsMagic
-- and the like), so responders can find themselves and their relatives.
CREATE TABLE IF NOT EXISTS tree_people (
  id serial PRIMARY KEY,
  name text NOT NULL,
  sex text NOT NULL DEFAULT '',
  birth text NOT NULL DEFAULT '',
  death text NOT NULL DEFAULT '',
  dead boolean NOT NULL DEFAULT false,
  parents int[] NOT NULL DEFAULT '{}',
  spouses int[] NOT NULL DEFAULT '{}',
  source text NOT NULL DEFAULT 'gedcom',
  -- The person's id in the file they came from, like @I12@.
  source_ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tree_people_parents_idx ON tree_people USING gin (parents);

-- The tree person a responder said is them.
ALTER TABLE ballots ADD COLUMN IF NOT EXISTS tree_person_id int REFERENCES tree_people(id) ON DELETE SET NULL;

-- Full schema for a new database. An existing database needs the files in
-- db/migrations run in order instead.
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

CREATE TABLE ballots (
  id serial PRIMARY KEY,
  user_id text NOT NULL UNIQUE,
  user_email text NOT NULL,
  voter_name text NOT NULL,
  voter_phone text,
  branch text NOT NULL,
  -- How the voter is related to their branch's head: child, grandchild,
  -- great-grandchild, great-great-grandchild or married-in. Null for friends.
  connection text,
  -- Everyone the voter responds for: [{name, email, phone, relation, personId?}].
  members jsonb NOT NULL DEFAULT '[]'::jsonb,
  household jsonb,
  reviewed_at timestamptz,
  party_size int NOT NULL CHECK (party_size BETWEEN 0 AND 50),
  party_names text[] NOT NULL DEFAULT '{}',
  -- Every weekend (by its Friday) the responder can make, in date order.
  weekends date[] NOT NULL DEFAULT '{}',
  -- Up to 3 favorites from weekends, top choice first. Null on older answers.
  preferred date[],
  favorite date,
  comment text,
  -- The tree person this responder said is them.
  tree_person_id int REFERENCES tree_people(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Organizer settings the site reads at request time, so they change without a deploy.
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

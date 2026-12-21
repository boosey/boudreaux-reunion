-- Full schema for a new database. An existing database needs the files in
-- db/migrations run in order instead.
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
  -- Everyone the voter responds for: [{name, email, phone, relation}].
  members jsonb NOT NULL DEFAULT '[]'::jsonb,
  party_size int NOT NULL CHECK (party_size BETWEEN 1 AND 50),
  party_names text[] NOT NULL DEFAULT '{}',
  -- Up to 3 Fridays, top choice first.
  weekends date[] NOT NULL DEFAULT '{}',
  favorite date,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

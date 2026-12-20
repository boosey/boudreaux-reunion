CREATE TABLE ballots (
  id serial PRIMARY KEY,
  user_id text NOT NULL UNIQUE,
  user_email text NOT NULL,
  voter_name text NOT NULL,
  branch text NOT NULL,
  party_size int NOT NULL CHECK (party_size BETWEEN 1 AND 50),
  party_names text[] NOT NULL DEFAULT '{}',
  weekends date[] NOT NULL DEFAULT '{}',
  favorite date,
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

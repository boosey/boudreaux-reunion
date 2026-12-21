import { redirect } from "next/navigation";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { matches } from "@/lib/matches";
import BallotForm, { type Ballot } from "./ballot-form";

export const dynamic = "force-dynamic";

export default async function VotePage() {
  const user = await session();
  if (!user) redirect("/auth/sign-in");

  // weekends: every weekend that works. preferred: up to three favorites, best first.
  const existing = await sql`
    SELECT household, user_email, voter_name, voter_phone, branch, connection, members, party_names,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) WITH ORDINALITY AS u(d, i) ORDER BY i) AS weekends,
           CASE WHEN preferred IS NULL THEN NULL ELSE
             ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(preferred) WITH ORDINALITY AS u(d, i) ORDER BY i) END AS preferred,
           to_char(favorite, 'YYYY-MM-DD') AS favorite, comment, tree_person_id
    FROM ballots WHERE user_id = ${user.id}
  `;
  const ballot = (existing[0] as Ballot | undefined) ?? null;
  const records = await matches();

  return (
    <BallotForm
      ballot={ballot}
      household={user.id}
      token={ballot ? await editToken(user.id) : undefined}
      records={records}
    />
  );
}

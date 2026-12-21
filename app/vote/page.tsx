import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { loadRecords } from "@/lib/tree-db";
import BallotForm, { type Ballot } from "./ballot-form";

export const dynamic = "force-dynamic";

export default async function VotePage() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");

  // weekends is kept in the order it was saved: top choice first.
  const existing = await sql`
    SELECT voter_name, voter_phone, branch, connection, members, party_names,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) WITH ORDINALITY AS u(d, i) ORDER BY i) AS weekends,
           to_char(favorite, 'YYYY-MM-DD') AS favorite, comment, tree_person_id
    FROM ballots WHERE user_id = ${user.id}
  `;
  const ballot = (existing[0] as Ballot | undefined) ?? null;
  const records = await loadRecords();

  return <BallotForm ballot={ballot} email={user.email} defaultName={user.name ?? ""} records={records} />;
}

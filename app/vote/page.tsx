import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import BallotForm, { type Ballot } from "./ballot-form";

export const dynamic = "force-dynamic";

export default async function VotePage() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");

  const existing = await sql`
    SELECT voter_name, branch, party_size, party_names,
           ARRAY(SELECT to_char(d, 'YYYY-MM-DD') FROM unnest(weekends) d) AS weekends,
           to_char(favorite, 'YYYY-MM-DD') AS favorite, comment
    FROM ballots WHERE user_id = ${user.id}
  `;
  const ballot = (existing[0] as Ballot | undefined) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pick the weekends that work</h1>
        <p className="mt-1 text-amber-950/80">Signed in as {user.email}</p>
      </div>
      <BallotForm ballot={ballot} defaultName={user.name ?? ""} />
    </div>
  );
}

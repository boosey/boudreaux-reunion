import { redirect } from "next/navigation";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { matches } from "@/lib/matches";
import { loadRecords } from "@/lib/tree-db";
import { FamilyRecords } from "@/lib/records";
import { FAMILY_BRANCHES } from "@/lib/family";
import { personKey } from "@/lib/count-once";
import Wizard, { type Ballot } from "./wizard";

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
  // Everyone else's answers; this household's own people come from its saved response.
  const records = await matches(user.id);
  // Who other responses already count as coming (names only), so step 4 can say so.
  const others = (await sql`
    SELECT voter_name, p->>'name' AS name FROM ballots, jsonb_array_elements(household) p
    WHERE jsonb_typeof(household) = 'array' AND (p->>'attending')::boolean AND user_id IS DISTINCT FROM ${user.id}
    ORDER BY updated_at
  `) as { voter_name: string; name: string }[];
  const taken: Record<string, string> = {};
  for (const o of others) taken[personKey(o.name)] = o.voter_name;
  const family = new FamilyRecords(await loadRecords());
  const heads = Object.fromEntries(
    FAMILY_BRANCHES.map((b) => {
      const id = family.heads.get(b);
      return [b, id !== undefined ? "r" + id : "head-" + b];
    }),
  );

  return (
    <Wizard
      ballot={ballot}
      household={user.id}
      email={user.email ?? ""}
      token={ballot ? await editToken(user.id) : undefined}
      records={records}
      heads={heads}
      taken={taken}
    />
  );
}

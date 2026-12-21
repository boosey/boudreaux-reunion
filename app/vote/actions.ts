"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { isConnection } from "@/lib/family";
import { matches } from "@/lib/matches";
import { responseSchema, validate, type Person } from "@/lib/household";

export async function saveBallot(
  household: string,
  input: unknown,
): Promise<{ error?: string; token?: string }> {
  const user = await session();
  if (!user) redirect("/");
  if (household !== user.id)
    return { error: "Your session changed. Reopen your private link." };
  const parsed = responseSchema.safeParse(input);
  if (!parsed.success)
    return { error: "Check names, email addresses and dates before saving." };
  const d = parsed.data;
  const error = validate(d);
  if (error) return { error };
  const [previous] =
    await sql`SELECT household FROM ballots WHERE user_id=${user.id}`;
  const owned = new Set(
    (previous?.household as Person[] | undefined)?.map((p) => p.id),
  );
  const catalog = new Map((await matches()).map((m) => [m.ref, m]));
  const ids = new Map(
    d.people.map((p) => [p.id, owned.has(p.id) ? p.id : crypto.randomUUID()]),
  );
  for (const p of d.people) {
    if (p.ref) {
      const match = catalog.get(p.ref);
      if (match && match.name!==p.name) p.uncertain=true;
      if (!match || match.dead !== p.dead)
        return {
          error:
            "A tree entry changed. Please reload and check " + p.name + ".",
        };
    }
    p.id = ids.get(p.id)!;
    p.target = ids.get(p.target) || "";
  }
  const [me, ...others] = d.people;
  const members = others
    .filter((p) => p.attending)
    .map(({ name, email, phone, role }) => ({
      name,
      email,
      phone,
      relation: role,
    }));
  const count = members.length + Number(me.attending);
  const treeId = /^r\d+$/.test(me.ref) ? Number(me.ref.slice(1)) : null;
  await sql`
    INSERT INTO ballots (user_id,user_email,voter_name,voter_phone,branch,connection,members,household,
      party_size,party_names,weekends,preferred,favorite,comment,tree_person_id)
    VALUES (${user.id},${me.email},${me.name},${me.phone},${d.branch},${isConnection(d.connection) ? d.connection : null},
      ${JSON.stringify(members)}::jsonb,${JSON.stringify(d.people)}::jsonb,${count},${members.map((m) => m.name)}::text[],
      ${d.available}::date[],${d.favorites}::date[],${d.favorites[0] || null},${d.comment},${treeId})
    ON CONFLICT (user_id) DO UPDATE SET
      user_email=excluded.user_email,voter_name=excluded.voter_name,voter_phone=excluded.voter_phone,
      branch=excluded.branch,connection=excluded.connection,members=excluded.members,household=excluded.household,
      party_size=excluded.party_size,party_names=excluded.party_names,weekends=excluded.weekends,
      preferred=excluded.preferred,favorite=excluded.favorite,comment=excluded.comment,
      tree_person_id=excluded.tree_person_id,reviewed_at=null,updated_at=now()
  `;
  for (const path of ["/vote", "/tree", "/results", "/organizer"]) revalidatePath(path);
  return { token: await editToken(user.id) };
}

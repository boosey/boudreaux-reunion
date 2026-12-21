"use server";

import { redirect } from "next/navigation";
import { session, editToken } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { BRANCHES, MAX_PICKS, WEEKEND_SET } from "@/lib/weekends";
import { isConnection, isFamilyBranch, isRelation, type Member } from "@/lib/family";

export type SaveState = { error?: string; token?: string } | null;

const MAX_MEMBERS = 49; // party_size is capped at 50, including the voter

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function parseMembers(raw: string): Member[] | null {
  let list: unknown;
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  return list.map((m) => {
    const o = (m ?? {}) as Record<string, unknown>;
    const relation = clean(o.relation, 40);
    const member: Member = {
      name: clean(o.name, 100),
      email: clean(o.email, 200),
      phone: clean(o.phone, 40),
      relation: isRelation(relation) ? relation : "",
    };
    if (typeof o.personId === "number" && Number.isInteger(o.personId) && o.personId > 0) member.personId = o.personId;
    return member;
  });
}

export async function saveBallot(_prev: SaveState, form: FormData): Promise<SaveState> {
  const user = await session();
  if (!user) redirect("/auth/sign-in");
  if (form.get("household") !== user.id) return { error: "Your session changed. Reopen your private link before saving." };
  const email = clean(form.get("email"), 200);

  const voterName = clean(form.get("voter_name"), 100);
  const voterPhone = clean(form.get("voter_phone"), 40) || null;
  const branch = String(form.get("branch") ?? "");
  const connectionRaw = String(form.get("connection") ?? "");
  const weekends = [...new Set(form.getAll("weekends").map(String))].filter((w) => WEEKEND_SET.has(w)).sort();
  let preferred = [...new Set(form.getAll("preferred").map(String))].filter((w) => weekends.includes(w));
  const comment = clean(form.get("comment"), 1000) || null;
  const members = parseMembers(String(form.get("members") ?? ""));
  const personRaw = Number(form.get("tree_person_id") || 0);

  if (!voterName) return { error: "Please enter your name." };
  if (!(BRANCHES as readonly string[]).includes(branch))
    return { error: "Please pick which branch of the family you're from." };
  const connection = isFamilyBranch(branch) ? connectionRaw : null;
  if (connection !== null && !isConnection(connection))
    return { error: `Please say how you're related to ${branch}.` };
  if (weekends.length === 0) return { error: "Please mark at least one weekend you could come." };
  if (preferred.length === 0 && weekends.length === 1) preferred = weekends;
  if (preferred.length === 0) return { error: "Please choose at least your top choice from the weekends you can make." };
  if (preferred.length > MAX_PICKS) return { error: `Please choose no more than ${MAX_PICKS} favorites.` };
  if (!members) return { error: "Something went wrong reading your family list. Please try again." };
  if (members.some((m) => !m.name)) return { error: "Every person you add needs a name. Remove any empty ones." };
  if (members.length > MAX_MEMBERS) return { error: `You can respond for up to ${MAX_MEMBERS} other people.` };

  // Only keep tree links to people who are really on the tree.
  const linked = [personRaw, ...members.map((m) => m.personId ?? 0)].filter((n) => Number.isInteger(n) && n > 0);
  const known = new Set(
    linked.length
      ? ((await sql`SELECT id FROM tree_people WHERE id = ANY(${linked}::int[])`) as { id: number }[]).map((r) => r.id)
      : [],
  );
  const treePersonId = known.has(personRaw) ? personRaw : null;
  for (const m of members) if (m.personId !== undefined && !known.has(m.personId)) delete m.personId;

  const partySize = 1 + members.length;
  const partyNames = members.map((m) => m.name);
  const favorite = preferred[0];

  await sql`
    INSERT INTO ballots (user_id, user_email, voter_name, voter_phone, branch, connection, members,
                         party_size, party_names, weekends, preferred, favorite, comment, tree_person_id)
    VALUES (${user.id}, ${email}, ${voterName}, ${voterPhone}, ${branch}, ${connection},
            ${JSON.stringify(members)}::jsonb, ${partySize}, ${partyNames}, ${weekends}::date[], ${preferred}::date[], ${favorite}, ${comment}, ${treePersonId})
    ON CONFLICT (user_id) DO UPDATE SET
      user_email = EXCLUDED.user_email,
      voter_name = EXCLUDED.voter_name,
      voter_phone = EXCLUDED.voter_phone,
      branch = EXCLUDED.branch,
      connection = EXCLUDED.connection,
      members = EXCLUDED.members,
      party_size = EXCLUDED.party_size,
      party_names = EXCLUDED.party_names,
      weekends = EXCLUDED.weekends,
      preferred = EXCLUDED.preferred,
      favorite = EXCLUDED.favorite,
      comment = EXCLUDED.comment,
      tree_person_id = EXCLUDED.tree_person_id,
      updated_at = now()
  `;
  return { token: await editToken(user.id) };
}

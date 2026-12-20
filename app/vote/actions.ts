"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { BRANCHES, WEEKEND_SET } from "@/lib/weekends";

export type SaveState = { error?: string; saved?: boolean } | null;

export async function saveBallot(_prev: SaveState, form: FormData): Promise<SaveState> {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");

  const voterName = String(form.get("voter_name") ?? "").trim();
  const branch = String(form.get("branch") ?? "");
  const partySize = Number(form.get("party_size"));
  const partyNames = String(form.get("party_names") ?? "")
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
  const weekends = form.getAll("weekends").map(String).filter((w) => WEEKEND_SET.has(w));
  const favoriteRaw = String(form.get("favorite") ?? "");
  const favorite = weekends.includes(favoriteRaw) ? favoriteRaw : null;
  const comment = String(form.get("comment") ?? "").trim().slice(0, 1000) || null;

  if (!voterName) return { error: "Please enter your name." };
  if (!(BRANCHES as readonly string[]).includes(branch))
    return { error: "Please pick which branch of the family you're from." };
  if (!Number.isInteger(partySize) || partySize < 1 || partySize > 50)
    return { error: "Please say how many people you're voting for (1 to 50)." };
  if (partyNames.length > partySize)
    return { error: `You named ${partyNames.length} people but said you're voting for ${partySize}.` };
  if (weekends.length === 0) return { error: "Please check at least one weekend that works." };

  await sql`
    INSERT INTO ballots (user_id, user_email, voter_name, branch, party_size, party_names, weekends, favorite, comment)
    VALUES (${user.id}, ${user.email}, ${voterName}, ${branch}, ${partySize}, ${partyNames}, ${weekends}::date[], ${favorite}, ${comment})
    ON CONFLICT (user_id) DO UPDATE SET
      voter_name = EXCLUDED.voter_name,
      branch = EXCLUDED.branch,
      party_size = EXCLUDED.party_size,
      party_names = EXCLUDED.party_names,
      weekends = EXCLUDED.weekends,
      favorite = EXCLUDED.favorite,
      comment = EXCLUDED.comment,
      updated_at = now()
  `;
  return { saved: true };
}

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth/server";
import { sql } from "@/lib/db";
import { isAdmin } from "@/lib/weekends";
import { birthYear, type GedPerson } from "@/lib/gedcom";

const MAX_PEOPLE = 20_000;

async function requireOrganizer() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user) redirect("/auth/sign-in");
  if (!isAdmin(user.email)) throw new Error("Only organizers can change the family tree.");
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim();
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function cleanPeople(raw: unknown): GedPerson[] {
  if (!Array.isArray(raw)) throw new Error("That file couldn't be read.");
  if (raw.length > MAX_PEOPLE) throw new Error(`The file has more than ${MAX_PEOPLE} people. Export a smaller part of the tree.`);
  const refs = (v: unknown) => (Array.isArray(v) ? v.map((x) => str(x, 40)).filter(Boolean) : []);
  return raw
    .map((o: Record<string, unknown>) => ({
      ref: str(o?.ref, 40),
      name: str(o?.name, 200),
      sex: (o?.sex === "M" || o?.sex === "F" ? o.sex : "") as GedPerson["sex"],
      birth: str(o?.birth, 60),
      death: str(o?.death, 60),
      dead: o?.dead === true,
      parents: refs(o?.parents),
      spouses: refs(o?.spouses),
    }))
    .filter((p) => p.ref && p.name);
}

export type Match = { ref: string; id: number; name: string; birth: string };

/** People in the file who may already be on the tree: same name, and same birth year when both have one. */
export async function findMatches(people: { ref: string; name: string; birth: string }[]): Promise<Match[]> {
  await requireOrganizer();
  const existing = (await sql`SELECT id, name, birth FROM tree_people`) as { id: number; name: string; birth: string }[];
  const byName = new Map<string, typeof existing>();
  for (const e of existing) byName.set(norm(e.name), [...(byName.get(norm(e.name)) ?? []), e]);
  const out: Match[] = [];
  for (const p of people.slice(0, MAX_PEOPLE)) {
    const y = birthYear(str(p.birth, 60));
    const hit = (byName.get(norm(str(p.name, 200))) ?? []).find((e) => {
      const ey = birthYear(e.birth);
      return y === null || ey === null || y === ey;
    });
    if (hit) out.push({ ref: str(p.ref, 40), id: hit.id, name: hit.name, birth: hit.birth });
  }
  return out;
}

export type ImportResult = { error?: string; added?: number; merged?: number };

/**
 * Adds the file's people to the tree in one transaction. `same` maps a file
 * ref to the tree person the organizer said it is; those are merged rather
 * than added twice.
 */
export async function importTree(rawPeople: unknown, same: Record<string, number>, source: string): Promise<ImportResult> {
  await requireOrganizer();
  let people: GedPerson[];
  try {
    people = cleanPeople(rawPeople);
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (!people.length) return { error: "There's no one to add." };

  const sameIds = [...new Set(Object.values(same).filter((n) => Number.isInteger(n) && n > 0))];
  const known = new Set(
    sameIds.length
      ? ((await sql`SELECT id FROM tree_people WHERE id = ANY(${sameIds}::int[])`) as { id: number }[]).map((r) => r.id)
      : [],
  );

  const fresh = people.filter((p) => !known.has(same[p.ref]));
  const newIds = fresh.length
    ? ((await sql`SELECT nextval(pg_get_serial_sequence('tree_people', 'id'))::int AS id FROM generate_series(1, ${fresh.length})`) as { id: number }[]).map((r) => r.id)
    : [];
  const idOf = new Map<string, number>();
  fresh.forEach((p, i) => idOf.set(p.ref, newIds[i]));
  for (const p of people) if (known.has(same[p.ref])) idOf.set(p.ref, same[p.ref]);
  const ids = (refs: string[]) => [...new Set(refs.map((r) => idOf.get(r)).filter((n): n is number => n !== undefined))];

  const label = source === "familysearch" ? "familysearch" : source === "ancestry" ? "ancestry" : "gedcom";
  const inserts = fresh.map((p) => ({
    id: idOf.get(p.ref),
    name: p.name,
    sex: p.sex,
    birth: p.birth,
    death: p.death,
    dead: p.dead,
    parents: ids(p.parents),
    spouses: ids(p.spouses),
    ref: p.ref,
  }));
  const merges = people
    .filter((p) => known.has(same[p.ref]))
    .map((p) => ({ id: same[p.ref], sex: p.sex, birth: p.birth, death: p.death, dead: p.dead, parents: ids(p.parents), spouses: ids(p.spouses) }));

  await sql.transaction([
    sql`
      INSERT INTO tree_people (id, name, sex, birth, death, dead, parents, spouses, source, source_ref)
      SELECT x.id, x.name, x.sex, x.birth, x.death, x.dead,
             ARRAY(SELECT jsonb_array_elements_text(x.parents)::int),
             ARRAY(SELECT jsonb_array_elements_text(x.spouses)::int),
             ${label}, x.ref
      FROM jsonb_to_recordset(${JSON.stringify(inserts)}::jsonb)
        AS x(id int, name text, sex text, birth text, death text, dead boolean, parents jsonb, spouses jsonb, ref text)
    `,
    sql`
      UPDATE tree_people t SET
        sex = CASE WHEN t.sex = '' THEN x.sex ELSE t.sex END,
        birth = CASE WHEN t.birth = '' THEN x.birth ELSE t.birth END,
        death = CASE WHEN t.death = '' THEN x.death ELSE t.death END,
        dead = t.dead OR x.dead,
        parents = ARRAY(SELECT DISTINCT unnest(t.parents || ARRAY(SELECT jsonb_array_elements_text(x.parents)::int))),
        spouses = ARRAY(SELECT DISTINCT unnest(t.spouses || ARRAY(SELECT jsonb_array_elements_text(x.spouses)::int)))
      FROM jsonb_to_recordset(${JSON.stringify(merges)}::jsonb)
        AS x(id int, sex text, birth text, death text, dead boolean, parents jsonb, spouses jsonb)
      WHERE t.id = x.id
    `,
  ]);

  revalidatePath("/tree");
  revalidatePath("/vote");
  revalidatePath("/tree/import");
  return { added: inserts.length, merged: merges.length };
}

/** Removes everyone loaded from files. Responses stay; their links to tree people are cleared. */
export async function clearTree(): Promise<ImportResult> {
  await requireOrganizer();
  await sql`DELETE FROM tree_people`;
  revalidatePath("/tree");
  revalidatePath("/vote");
  revalidatePath("/tree/import");
  return {};
}

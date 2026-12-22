import { sql } from "./db";
import { loadRecords } from "./tree-db";
import { FamilyRecords } from "./records";
import { FAMILY_BRANCHES } from "./family";
import { identity, type Match, type Person } from "./household";

// Never include contact details, ballot IDs or edit credentials in search results.
/** Everyone on the tree. Pass a household id to leave out that household's own answers. */
export async function matches(exceptUser?: string) {
  const records = await loadRecords();
  const family = new FamilyRecords(records);
  const results = new Map<string, Match>();
  for (const r of records) {
    const ref = "r" + r.id;
    results.set(ref, {
      ref,
      name: r.name,
      maiden: "",
      dead: r.dead,
      branch: family.place.get(r.id)?.branch || "",
      relatives: [
        ...r.parents.map((id) => ({ ref: "r" + id, role: "Parent" })),
        ...r.spouses.map((id) => ({ ref: "r" + id, role: "Spouse" })),
        ...(family.children.get(r.id) || []).map((id) => ({
          ref: "r" + id,
          role: "Child",
        })),
      ],
      context: r.parents
        .map((id) => family.byId.get(id)?.name)
        .filter(Boolean)
        .join(" & "),
    });
  }
  for (const branch of FAMILY_BRANCHES) {
    if (!family.heads.has(branch)) {
      const ref = "head-" + branch;
      results.set(ref, {
        ref,
        name: branch + " Boudreaux",
        maiden: "",
        dead: false,
        branch,
        context: "Alex & Iola",
      });
    }
  }
  const rows =
    (await sql`SELECT household,branch FROM ballots WHERE household IS NOT NULL
      AND user_id IS DISTINCT FROM ${exceptUser ?? null} ORDER BY created_at`) as {
      household: Person[];
      branch: string;
    }[];
  for (const { household, branch } of rows) {
    for (const p of household) {
      const ref = identity(p);
      if ((!results.has(ref) || !p.ref) && ref.startsWith("u")) {
        results.set(ref, {
          ref,
          name: p.name,
          maiden: p.maiden,
          dead: p.dead,
          branch,
          context: household
            .filter(
              (x) =>
                !x.uncertain &&
                x.target === p.id &&
                /parent|Father|Mother/i.test(x.role),
            )
            .map((x) => x.name)
            .join(" & "),
        });
      }
    }
  }
  for (const { household } of rows) {
    for (const person of household) {
      const target = household.find((t) => t.id === person.target);
      if (!target || person.uncertain) continue;
      const entry = results.get(identity(target));
      if (!entry) continue;
      entry.relatives ??= [];
      const ref = identity(person);
      if (!entry.relatives.some((r) => r.ref === ref))
        entry.relatives.push({ ref, role: person.role });
    }
  }
  return [...results.values()];
}

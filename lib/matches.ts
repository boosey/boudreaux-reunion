import { sql } from "./db";
import { loadRecords } from "./tree-db";
import { FamilyRecords } from "./records";
import { FAMILY_BRANCHES } from "./family";
import { identity, type Match, type Person } from "./household";

// Never include contact details, ballot IDs or edit credentials in search results.
export async function matches() {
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
    (await sql`SELECT household,branch FROM ballots WHERE household IS NOT NULL ORDER BY created_at`) as {
      household: Person[];
      branch: string;
    }[];
  for (const { household, branch } of rows) {
    for (const p of household) {
      const ref = identity(p);
      if (!results.has(ref) && ref.startsWith("u")) {
        results.set(ref, {
          ref,
          name: p.name,
          maiden: p.maiden,
          dead: p.dead,
          branch,
          context: household
            .filter(
              (x) => x.target === p.id && /parent|Father|Mother/i.test(x.role),
            )
            .map((x) => x.name)
            .join(" & "),
        });
      }
    }
  }
  return [...results.values()];
}

import { sql } from "./db";
import { birthYear } from "./gedcom";
import type { ChartRecord } from "./chart";

/**
 * Everyone loaded from family-tree files. Dates stay on the server: only the
 * years of people who have died go out, plus a birth order for sorting siblings.
 */
export async function loadRecords(): Promise<ChartRecord[]> {
  const rows = (await sql`SELECT id, name, sex, dead, parents, spouses, birth, death FROM tree_people ORDER BY id`) as (ChartRecord & {
    birth: string;
    death: string;
  })[];
  const born = rows.map((r) => birthYear(r.birth));
  const ranked = [...new Set(born.filter((y): y is number => y !== null))].sort((a, b) => a - b);
  return rows.map((row, i) => {
    const { birth: _b, death, ...r } = row; // eslint-disable-line @typescript-eslint/no-unused-vars
    const b = born[i];
    const d = birthYear(death);
    return {
      ...r,
      birthRank: b === null ? null : ranked.indexOf(b),
      ...(r.dead && { years: b || d ? `${b ?? "?"}–${d ?? "?"}` : "Deceased" }),
    };
  });
}

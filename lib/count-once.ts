/**
 * When two responses include the same person as coming, count that person once, using the newest
 * response that includes them. Responses from before households were saved count their party size as is.
 */
export type CountRow = {
  id: string;
  voter: string;
  updated: string;
  party_size: number;
  coming: string[] | null;
  /** People in `coming` who count extra (Alex and Iola's grandchildren). */
  boosted?: string[];
};
export type Overlap = { name: string; voters: string[]; used: string };

export const personKey = (name: string) => name.toLowerCase().trim().replace(/\s+/g, " ");

export function countOnce(rows: CountRow[], boost = 1) {
  const newestFirst = [...rows].sort((a, b) => b.updated.localeCompare(a.updated));
  const owner = new Map<string, CountRow>();
  const seenIn = new Map<string, { name: string; voters: string[] }>();
  for (const r of newestFirst) {
    for (const name of r.coming ?? []) {
      const k = personKey(name);
      if (!owner.has(k)) owner.set(k, r);
      const s = seenIn.get(k) ?? { name, voters: [] };
      if (!s.voters.includes(r.voter)) s.voters.push(r.voter);
      seenIn.set(k, s);
    }
  }
  const counted = new Map<string, number>();
  for (const r of rows) counted.set(r.id, r.coming ? 0 : r.party_size);
  // The same, with each boosted person worth `boost` people when weekends are scored.
  // Being a grandchild doesn't depend on who answered, so a boost found in any response applies.
  const boosted = new Set(rows.flatMap((r) => (r.boosted ?? []).map(personKey)));
  const weighted = new Map(counted);
  for (const [k, r] of owner) {
    counted.set(r.id, (counted.get(r.id) ?? 0) + 1);
    const extra = boosted.has(k) ? boost : 1;
    weighted.set(r.id, (weighted.get(r.id) ?? 0) + extra);
  }
  const overlaps: Overlap[] = [...seenIn.entries()]
    .filter(([, s]) => s.voters.length > 1)
    .map(([k, s]) => ({ name: s.name, voters: [...s.voters].reverse(), used: owner.get(k)!.voter }));
  /** personKey → id of the response that counts that person. */
  const countedIn = new Map([...owner].map(([k, r]) => [k, r.id]));
  return { counted, weighted, overlaps, countedIn };
}

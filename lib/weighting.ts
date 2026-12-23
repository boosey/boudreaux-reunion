// Alex and Iola's grandchildren (the first cousins) count extra when weekends are scored,
// because getting them there matters most. The multiplier is an organizer setting.

export const DEFAULT_GRANDCHILD_WEIGHT = 1.25;
export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 5;

export function parseWeight(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").trim());
  return Number.isFinite(n) && n >= MIN_WEIGHT && n <= MAX_WEIGHT ? Math.round(n * 100) / 100 : null;
}

type HouseholdPerson = { id: string; ref: string; name: string; role: string; target: string; attending: boolean };

/** Tree ids are saved on a household person as "r<id>". */
const treeId = (ref: string) => (/^r\d+$/.test(ref) ? Number(ref.slice(1)) : null);

/**
 * Names of the attending people in a household who are grandchildren of Alex and Iola.
 * `generation` maps a tree id to its generation (Alex and Iola = 1, their children = 2).
 * Someone added on the site counts when they were added as the child of one of Alex and Iola's children.
 */
export function grandchildren(household: HouseholdPerson[], generation: (id: number) => number | undefined): string[] {
  const byId = new Map(household.map((p) => [p.id, p]));
  const gen = (p: HouseholdPerson | undefined): number | undefined => {
    if (!p) return undefined;
    const t = treeId(p.ref);
    if (t !== null) return generation(t);
    if (/child/i.test(p.role)) {
      const parent = gen(byId.get(p.target));
      return parent === undefined ? undefined : parent + 1;
    }
    return undefined;
  };
  return household.filter((p) => p.attending && gen(p) === 3).map((p) => p.name);
}

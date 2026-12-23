import { sql } from "./db";
import { DEFAULT_GRANDCHILD_WEIGHT, parseWeight } from "./weighting";

/** The grandchild multiplier from the organizer page, or the default before one is saved. */
export async function grandchildWeight(): Promise<number> {
  try {
    const [row] = (await sql`SELECT value FROM settings WHERE key = 'grandchild_weight'`) as { value: string }[];
    return parseWeight(row?.value) ?? DEFAULT_GRANDCHILD_WEIGHT;
  } catch {
    // The settings table isn't there yet (migration 006 not applied).
    return DEFAULT_GRANDCHILD_WEIGHT;
  }
}

export async function saveGrandchildWeight(weight: number) {
  await sql`INSERT INTO settings (key, value) VALUES ('grandchild_weight', ${String(weight)})
            ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`;
}

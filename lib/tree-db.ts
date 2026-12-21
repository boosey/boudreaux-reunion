import { sql } from "./db";
import type { TreeRecord } from "./records";

/** Everyone loaded from family-tree files. Dates stay on the server. */
export async function loadRecords(): Promise<TreeRecord[]> {
  return (await sql`SELECT id, name, sex, dead, parents, spouses FROM tree_people ORDER BY id`) as TreeRecord[];
}

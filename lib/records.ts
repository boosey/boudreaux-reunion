// People loaded from a family-tree file, and how they fit the reunion tree:
// which branch they're in, who their relatives are, and how to search them.
// Pure functions, used on the server and in the response form.

import { CONNECTIONS, FAMILY_BRANCHES, type Connection, type FamilyBranch, type PlacedPerson, type Relation } from "./family";

export type TreeRecord = {
  id: number;
  name: string;
  sex: string; // "M", "F" or ""
  dead: boolean;
  parents: number[];
  spouses: number[];
};

const lower = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const firstName = (s: string) => s.split(" ")[0];

export class FamilyRecords {
  readonly byId = new Map<number, TreeRecord>();
  readonly children = new Map<number, number[]>();
  readonly heads = new Map<FamilyBranch, number>();
  // Branch and generation (Alex & Iola = 1) of each descendant of a branch head.
  readonly place = new Map<number, { branch: FamilyBranch; generation: number }>();

  constructor(readonly list: TreeRecord[]) {
    for (const r of list) this.byId.set(r.id, r);
    for (const r of list)
      for (const p of r.parents) if (this.byId.has(p)) this.children.set(p, [...(this.children.get(p) ?? []), r.id]);

    for (const branch of FAMILY_BRANCHES) {
      const b = lower(branch);
      const candidates = list.filter((r) => {
        const n = lower(r.name);
        return n === b || n.startsWith(b + " ");
      });
      // Prefer a child of Alex or Iola, then whoever has the most descendants.
      const score = (r: TreeRecord) =>
        (r.parents.some((p) => /^(alex|iola)\b/.test(lower(this.byId.get(p)?.name ?? ""))) ? 1e6 : 0) + this.descendants(r.id).length;
      const head = candidates.sort((a, c) => score(c) - score(a))[0];
      if (!head) continue;
      this.heads.set(branch, head.id);
      const queue: [number, number][] = [[head.id, 2]];
      while (queue.length) {
        const [id, gen] = queue.shift()!;
        if (this.place.has(id)) continue;
        this.place.set(id, { branch, generation: gen });
        for (const k of this.children.get(id) ?? []) queue.push([k, gen + 1]);
      }
    }
  }

  descendants(id: number): number[] {
    const out: number[] = [];
    const seen = new Set([id]);
    const queue = [...(this.children.get(id) ?? [])];
    while (queue.length) {
      const k = queue.shift()!;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(k);
      queue.push(...(this.children.get(k) ?? []));
    }
    return out;
  }

  /** Everyone placed on the reunion tree, for the tree views. Spouses sit beside the person they married. */
  placed(): PlacedPerson[] {
    const out: PlacedPerson[] = [];
    for (const [id, at] of this.place) {
      if (at.generation <= 2) continue;
      const r = this.byId.get(id)!;
      out.push({ name: r.name, tag: "", record: true, ...at });
    }
    for (const [id, at] of this.place) {
      if (at.generation <= 2) continue;
      const r = this.byId.get(id)!;
      for (const s of r.spouses) {
        const sp = this.byId.get(s);
        if (!sp || this.place.has(s)) continue;
        out.push({ name: sp.name, tag: `Married ${firstName(r.name)}`, record: true, ...at });
      }
    }
    return out;
  }

  /** The branch and connection to prefill for someone who picked themselves on the tree. */
  locate(id: number): { branch: FamilyBranch; connection: Connection } | null {
    const at = this.place.get(id);
    if (at && at.generation > 2) {
      const c = CONNECTIONS.find((x) => x.generation === at.generation);
      return c ? { branch: at.branch, connection: c.value } : null;
    }
    for (const s of this.byId.get(id)?.spouses ?? []) {
      const sp = this.place.get(s);
      if (sp && sp.generation > 2) return { branch: sp.branch, connection: "married-in" };
    }
    return null;
  }

  /** A short line to tell people with the same name apart in search results. */
  hint(id: number): string {
    const r = this.byId.get(id);
    if (!r) return "";
    const parents = r.parents.map((p) => this.byId.get(p)?.name).filter(Boolean) as string[];
    if (parents.length) return `Child of ${parents.map(firstName).join(" & ")}`;
    const sp = r.spouses.map((s) => this.byId.get(s)?.name).filter(Boolean) as string[];
    if (sp.length) return `Married to ${sp[0]}`;
    return "";
  }

  search(query: string, limit = 8): TreeRecord[] {
    const words = lower(query).split(" ").filter(Boolean);
    if (!words.length) return [];
    return this.list
      .filter((r) => !r.dead)
      .filter((r) => {
        const n = lower(r.name);
        return words.every((w) => n.includes(w));
      })
      .slice(0, limit);
  }

  /** Living relatives the responder may be answering for, with their relationship to the responder. */
  relatives(id: number): { person: TreeRecord; relation: Relation | "" }[] {
    const out: { person: TreeRecord; relation: Relation | "" }[] = [];
    const seen = new Set([id]);
    const add = (ids: number[], male: Relation, female: Relation) => {
      for (const x of ids) {
        const r = this.byId.get(x);
        if (!r || seen.has(x)) continue;
        seen.add(x);
        if (!r.dead) out.push({ person: r, relation: male === female || r.sex === "M" ? male : r.sex === "F" ? female : "" });
      }
    };
    const me = this.byId.get(id);
    if (!me) return out;
    const kids = (ids: number[]) => ids.flatMap((k) => this.children.get(k) ?? []);
    add(me.spouses, "Spouse", "Spouse");
    const c1 = this.children.get(id) ?? [];
    add(c1, "Son", "Daughter");
    const c2 = kids(c1);
    add(c2, "Grandson", "Granddaughter");
    add(kids(c2), "Great grandson", "Great granddaughter");
    add(me.parents, "Father", "Mother");
    add(
      me.parents.flatMap((p) => this.byId.get(p)?.parents ?? []),
      "Grandfather",
      "Grandmother",
    );
    return out;
  }
}

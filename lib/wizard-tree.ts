// The family tree behind the step-by-step response: everyone already known
// (loaded records and other households' answers) plus the people this
// household is adding, and helpers to grow it. Pure functions.

import { blank, identity, parentRoles, type Match, type Person } from "./household";

export type TNode = {
  ref: string;
  name: string;
  dead: boolean;
  parents: string[];
  spouses: string[];
  local?: string; // id in this household's people
  added?: boolean; // new to the tree, added in this response
};
export type Graph = Map<string, TNode>;

/** One person with the people they married and their children, as shown in the vertical tree. */
export type TFam = { node: TNode; spouses: TNode[]; children: TFam[]; depth: number };

const childRoles = ["Child", "Son", "Daughter", "Adopted child"];
const spouseRoles = ["Spouse", "Partner"];

export function graph(records: Match[], people: Person[]): Graph {
  const g: Graph = new Map();
  const node = (ref: string, name: string, dead: boolean) => {
    let n = g.get(ref);
    if (!n) g.set(ref, (n = { ref, name, dead, parents: [], spouses: [] }));
    return n;
  };
  const push = (list: string[], v: string) => {
    if (!list.includes(v)) list.push(v);
  };
  // a is <role> of b
  const relate = (a: string, role: string, b: string) => {
    const A = g.get(a);
    const B = g.get(b);
    if (!A || !B || a === b) return;
    if (parentRoles.includes(role)) push(B.parents, a);
    else if (childRoles.includes(role)) push(A.parents, b);
    else if (spouseRoles.includes(role)) {
      push(A.spouses, b);
      push(B.spouses, a);
    }
  };
  for (const r of records) node(r.ref, r.name, r.dead);
  for (const r of records) for (const rel of r.relatives ?? []) relate(rel.ref, rel.role, r.ref);

  const keyOf = new Map(people.map((p) => [p.id, identity(p)]));
  for (const p of people) {
    const n = node(identity(p), p.name, p.dead);
    if (p.name) n.name = p.name;
    n.local = p.id;
    if (!p.ref) n.added = true;
  }
  for (const p of people) {
    const t = keyOf.get(p.target);
    if (t && !p.uncertain) relate(identity(p), p.role, t);
  }
  // Someone added as a couple's child is the child of both of them.
  for (const n of g.values()) {
    if (!n.added || n.parents.length !== 1) continue;
    const other = g.get(n.parents[0])?.spouses ?? [];
    if (other.length === 1) n.parents.push(other[0]);
  }
  return g;
}

/** The branch below its head, couples side by side and children nested under them. */
export function subtree(g: Graph, rootRef: string): TFam | null {
  const root = g.get(rootRef);
  if (!root) return null;
  const kids = new Map<string, string[]>();
  for (const n of g.values()) for (const p of n.parents) kids.set(p, [...(kids.get(p) ?? []), n.ref]);
  const seen = new Set<string>();
  const visit = (n: TNode, depth: number): TFam => {
    seen.add(n.ref);
    const spouses = n.spouses.map((s) => g.get(s)!).filter((s) => s && !seen.has(s.ref));
    for (const s of spouses) seen.add(s.ref);
    const children = [...new Set([n, ...spouses].flatMap((x) => kids.get(x.ref) ?? []))]
      .map((k) => g.get(k)!)
      .filter((c) => !seen.has(c.ref));
    for (const c of children) seen.add(c.ref);
    return { node: n, spouses, children: children.map((c) => visit(c, depth + 1)), depth };
  };
  return visit(root, 0);
}

/** Where each person sits: generations below the branch head, and whether they married in. */
export function positions(fam: TFam | null) {
  const out = new Map<string, { depth: number; marriedIn: boolean }>();
  const walk = (f: TFam) => {
    out.set(f.node.ref, { depth: f.depth, marriedIn: false });
    for (const s of f.spouses) out.set(s.ref, { depth: f.depth, marriedIn: true });
    f.children.forEach(walk);
  };
  if (fam) walk(fam);
  return out;
}

const CONNECTIONS = ["", "child", "grandchild", "great-grandchild", "great-great-grandchild"];

/** The responder's connection to the head of their branch. */
export function connectionOf(fam: TFam | null, selfRef: string): string {
  const at = positions(fam).get(selfRef);
  if (!at) return "";
  if (at.marriedIn) return at.depth === 0 ? "" : "married-in";
  return CONNECTIONS[at.depth] ?? "";
}

/** The responder, their spouses and everyone descended from them: the part of the tree they can add to. */
export function line(g: Graph, selfRef: string): Set<string> {
  const me = g.get(selfRef);
  const out = new Set<string>(me ? [selfRef, ...me.spouses] : []);
  let grew = true;
  while (grew) {
    grew = false;
    for (const n of g.values()) {
      if (out.has(n.ref)) continue;
      if (n.parents.some((p) => out.has(p))) {
        out.add(n.ref);
        grew = true;
      }
    }
  }
  return out;
}

/** Who a responder may answer for: themselves, their spouses, descendants and descendants' spouses, and their parents. */
export function answerable(g: Graph, selfRef: string): Set<string> {
  const me = g.get(selfRef);
  const out = line(g, selfRef);
  for (const ref of [...out]) for (const s of g.get(ref)?.spouses ?? []) out.add(s);
  for (const p of me?.parents ?? []) out.add(p);
  return out;
}

let counter = 0;
export const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `n${Date.now()}-${counter++}`;

/**
 * Makes sure a tree person is in the household list, with a relationship that
 * links them back to the responder, and returns their id there.
 */
export function ensure(people: Person[], g: Graph, ref: string): { people: Person[]; id: string } {
  const found = people.find((p) => identity(p) === ref);
  if (found) return { people, id: found.id };
  const n = g.get(ref);
  if (!n) throw new Error("Unknown person " + ref);
  const selfRef = identity(people[0]);
  const me = g.get(selfRef);
  let role = "Other";
  let target = people[0].id;
  if (me?.spouses.includes(ref)) role = "Spouse";
  else if (me?.parents.includes(ref)) role = "Parent";
  else {
    const mine = line(g, selfRef);
    const parent = n.parents.find((p) => mine.has(p));
    if (parent && mine.has(ref)) {
      const r = ensure(people, g, parent);
      people = r.people;
      target = r.id;
      role = "Child";
    } else if (n.spouses.some((x) => mine.has(x) && x !== selfRef)) {
      // Husband or wife of one of the responder's descendants.
      const r = ensure(people, g, n.spouses.find((x) => mine.has(x) && x !== selfRef)!);
      people = r.people;
      target = r.id;
      role = "Spouse";
    } else if (me && n.parents.some((p) => me.parents.includes(p))) role = "Sibling";
  }
  const p: Person = { ...blank(newId(), role, target), ref, name: n.name, dead: n.dead, attending: false };
  return { people: [...people, p], id: p.id };
}

/** Removes someone this household added, along with everyone added through them. */
export function removeAdded(people: Person[], id: string): Person[] {
  const gone = new Set([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of people)
      if (!gone.has(p.id) && gone.has(p.target)) {
        gone.add(p.id);
        grew = true;
      }
  }
  return people.filter((p) => !gone.has(p.id));
}

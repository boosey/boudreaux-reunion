// Builds a classic family tree chart, couples side by side with their
// children below, from the loaded family records and everyone's responses.
// Pure functions, used by the /tree page and the response form's preview.

import {
  FAMILY_BRANCHES,
  isFamilyBranch,
  type FamilyBranch,
  type Member,
} from "./family";
import { identity, parentRoles, type Person } from "./household";
import { FamilyRecords, type TreeRecord } from "./records";

// years is only set for people who have died; birthRank orders siblings without revealing dates.
export type ChartRecord = TreeRecord & {
  years?: string;
  birthRank?: number | null;
};

export type ChartResponse = {
  household?: Person[] | null;
  voterName: string;
  branch: string;
  connection: string | null;
  members: Member[];
  treePersonId: number | null;
  mine: boolean;
};

export type ChartPerson = {
  key: string;
  name: string;
  years?: string; // only for people who have died, e.g. "1902–1966"
  dead: boolean;
  you?: boolean; // the person viewing
  mine?: boolean; // in the viewer's own response
  responded?: boolean; // included in someone's response
};

/** One person, the people they married, and their children below them. */
export type ChartFamily = {
  person: ChartPerson;
  spouses: ChartPerson[];
  children: ChartFamily[];
};

export type LoosePerson = { name: string; branch: string; mine: boolean };

export type Chart = {
  root: ChartFamily;
  heads: Partial<Record<FamilyBranch, string>>; // branch -> key of the head's family in root.children
  loose: LoosePerson[]; // people from responses who can't be placed on the chart yet
  count: number; // people on the chart
  friends: number;
};

type GNode = {
  key: string;
  name: string;
  sex: string;
  dead: boolean;
  years?: string;
  birth: number | null;
  order: number;
  parents: string[];
  spouses: string[];
  record: boolean;
  you?: boolean;
  mine?: boolean;
  responded?: boolean;
  branch?: string;
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function buildChart(
  records: ChartRecord[],
  responses: ChartResponse[],
): Chart {
  const fam = new FamilyRecords(records);
  const nodes = new Map<string, GNode>();
  let order = 0;
  const add = (n: Omit<GNode, "order">) => {
    const node = { ...n, order: order++ };
    nodes.set(node.key, node);
    return node;
  };
  const link = (list: string[], key: string) => {
    if (!list.includes(key)) list.push(key);
  };
  const marry = (a: GNode, b: GNode) => {
    if (a.key === b.key) return;
    link(a.spouses, b.key);
    link(b.spouses, a.key);
  };

  for (const r of records)
    add({
      key: `r${r.id}`,
      name: r.name,
      sex: r.sex,
      dead: r.dead,
      years: r.dead ? (r.years ?? "Deceased") : undefined,
      birth: r.birthRank ?? null,
      parents: r.parents.filter((p) => fam.byId.has(p)).map((p) => `r${p}`),
      spouses: r.spouses.filter((s) => fam.byId.has(s)).map((s) => `r${s}`),
      record: true,
    });

  // Alex and Iola, and the four branch heads. Stand-ins fill any gap in the records.
  const headIds = FAMILY_BRANCHES.map((b) => fam.heads.get(b)).filter(
    (n): n is number => n !== undefined,
  );
  const rootIds = headIds.length
    ? (fam.byId.get(headIds[0])?.parents ?? [])
    : [];
  const rootRecords = rootIds.map((id) => nodes.get(`r${id}`)!).filter(Boolean);
  let root = rootRecords.find((n) => n.sex === "M") ?? rootRecords[0];
  if (!root) {
    root = add({
      key: "root-alex",
      name: "Alex Boudreaux",
      sex: "M",
      dead: true,
      years: "Deceased",
      birth: null,
      parents: [],
      spouses: [],
      record: false,
    });
    const iola = add({
      key: "root-iola",
      name: "Iola Boudreaux",
      sex: "F",
      dead: true,
      years: "Deceased",
      birth: null,
      parents: [],
      spouses: [],
      record: false,
    });
    marry(root, iola);
  }
  const heads = new Map<FamilyBranch, GNode>();
  for (const b of FAMILY_BRANCHES) {
    const id = fam.heads.get(b);
    const n = id !== undefined ? nodes.get(`r${id}`) : undefined;
    heads.set(
      b,
      n ??
        add({
          key: `head-${b}`,
          name: `${b} Boudreaux`,
          sex: b === "Clara Mae" ? "F" : "M",
          dead: false,
          birth: null,
          parents: [root.key, ...root.spouses],
          spouses: [],
          record: false,
        }),
    );
    heads.get(b)!.branch = b;
  }

  // The same name already on the chart, if exactly one person has it.
  const byName = (name: string) => {
    const k = norm(name);
    if (!k) return undefined;
    const hits = [...nodes.values()].filter((n) => norm(n.name) === k);
    return hits.length === 1 ? hits[0] : undefined;
  };
  const person = (name: string, sex = "") =>
    byName(name) ??
    add({
      key: `x${order}`,
      name,
      sex,
      dead: false,
      birth: null,
      parents: [],
      spouses: [],
      record: false,
    });

  let friends = 0;
  const fromResponses = new Set<string>();
  for (const res of responses) {
    if (res.household?.length) {
      const local = new Map<string, GNode>();
      for (const p of res.household) {
        const key = identity(p);
        const n =
          nodes.get(key) ??
          add({
            key,
            name: p.name,
            sex: "",
            dead: p.dead,
            years: p.dead ? "Deceased" : undefined,
            birth: null,
            parents: [],
            spouses: [],
            record: false,
          });
        local.set(p.id, n);
        n.responded ||= p.attending;
        n.mine ||= res.mine;
        n.you ||= res.mine && p.role === "Self";
        n.branch ??= res.branch;
        if (!n.record) fromResponses.add(key);
        const target = local.get(p.target);
        if (p.uncertain) continue;
        if (target && n !== target) {
          if (parentRoles.includes(p.role)) link(target.parents, n.key);
          if (["Child", "Son", "Daughter", "Adopted child"].includes(p.role))
            link(n.parents, target.key);
          if (p.role === "Spouse") marry(n, target);
        }
        if (
          p.role === "Self" &&
          isFamilyBranch(res.branch) &&
          res.connection === "child" &&
          !n.parents.length
        ) {
          const head = heads.get(res.branch)!;
          if (n !== head) link(n.parents, head.key);
        }
      }
      continue;
    }
    if (!isFamilyBranch(res.branch)) {
      friends += 1 + res.members.length;
      continue;
    }
    const mark = (n: GNode) => {
      n.responded = true;
      if (res.mine) n.mine = true;
      if (!n.record) fromResponses.add(n.key);
      n.branch ??= res.branch;
    };
    const me =
      (res.treePersonId !== null && nodes.get(`r${res.treePersonId}`)) ||
      person(res.voterName || (res.mine ? "You" : "Unnamed"));
    mark(me);
    if (res.mine) me.you = true;
    if (!me.record && res.connection === "child" && !me.parents.length)
      me.parents = [heads.get(res.branch)!.key];

    for (const m of res.members) {
      const linked =
        m.personId !== undefined ? nodes.get(`r${m.personId}`) : undefined;
      const sex = /^(Father|Grandfather|Son|Grandson|Great grandson)$/.test(
        m.relation,
      )
        ? "M"
        : /^(Mother|Grandmother|Daughter|Granddaughter|Great granddaughter)$/.test(
              m.relation,
            )
          ? "F"
          : "";
      const n =
        linked ??
        person(
          m.name ||
            (m.relation ? `Your ${m.relation.toLowerCase()}` : "Unnamed"),
          sex,
        );
      mark(n);
      if (n.record || n.key === me.key) continue;
      if (m.relation === "Spouse") marry(me, n);
      else if (
        (m.relation === "Son" || m.relation === "Daughter") &&
        !n.parents.length
      )
        n.parents = [me.key, ...(me.spouses.length === 1 ? me.spouses : [])];
      else if (
        (m.relation === "Father" || m.relation === "Mother") &&
        me.parents.length < 2
      )
        link(me.parents, n.key);
    }
  }

  // Walk down from Alex and Iola.
  const kids = new Map<string, string[]>();
  for (const n of nodes.values())
    for (const p of n.parents) kids.set(p, [...(kids.get(p) ?? []), n.key]);
  const seen = new Set<string>();
  const show = (n: GNode): ChartPerson => ({
    key: n.key,
    name: n.name,
    years: n.years,
    dead: n.dead,
    ...(n.you && { you: true }),
    ...(n.mine && { mine: true }),
    ...(n.responded && { responded: true }),
  });
  const branchOrder = (n: GNode) =>
    n.branch && heads.get(n.branch as FamilyBranch) === n
      ? FAMILY_BRANCHES.indexOf(n.branch as FamilyBranch)
      : 99;
  const visit = (n: GNode): ChartFamily => {
    seen.add(n.key);
    const spouses = n.spouses
      .map((k) => nodes.get(k)!)
      .filter((s) => s && !seen.has(s.key));
    for (const s of spouses) seen.add(s.key);
    const parents = [n.key, ...spouses.map((s) => s.key)];
    const children = [...new Set(parents.flatMap((p) => kids.get(p) ?? []))]
      .map((k) => nodes.get(k)!)
      .filter((c) => !seen.has(c.key))
      .sort(
        (a, b) =>
          branchOrder(a) - branchOrder(b) ||
          (a.birth !== null && b.birth !== null ? a.birth - b.birth : 0) ||
          a.order - b.order,
      );
    for (const c of children) seen.add(c.key);
    return {
      person: show(n),
      spouses: spouses.map(show),
      children: children.map(visit),
    };
  };
  const tree = visit(root);

  const headKeys: Partial<Record<FamilyBranch, string>> = {};
  for (const [b, n] of heads)
    if (tree.children.some((c) => c.person.key === n.key)) headKeys[b] = n.key;

  const loose = [...fromResponses]
    .filter((k) => !seen.has(k))
    .map((k) => nodes.get(k)!)
    .map((n) => ({ name: n.name, branch: n.branch ?? "", mine: !!n.mine }));

  return { root: tree, heads: headKeys, loose, count: seen.size, friends };
}

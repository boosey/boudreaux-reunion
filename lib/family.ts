// Family tree rules shared by the response form (live preview) and the
// /tree page (everyone's answers together).
//
// Generations count down from Alex and Iola: they are generation 1, their
// children Irving, Jerry, Calvin and Clara Mae are generation 2, and so on.

export const FAMILY_BRANCHES = ["Irving", "Jerry", "Calvin", "Clara Mae"] as const;
export type FamilyBranch = (typeof FAMILY_BRANCHES)[number];

export function isFamilyBranch(b: string): b is FamilyBranch {
  return (FAMILY_BRANCHES as readonly string[]).includes(b);
}

// How the person responding is related to the head of their branch.
export const CONNECTIONS = [
  { value: "child", label: "child", generation: 3 },
  { value: "grandchild", label: "grandchild", generation: 4 },
  { value: "great-grandchild", label: "great-grandchild", generation: 5 },
  { value: "great-great-grandchild", label: "great-great-grandchild", generation: 6 },
  { value: "married-in", label: "married into the family", generation: null },
] as const;
export type Connection = (typeof CONNECTIONS)[number]["value"];

export function isConnection(c: string): c is Connection {
  return CONNECTIONS.some((x) => x.value === c);
}

// Relationship of each person to the one responding, and how many
// generations below (+) or above (-) the responder they are.
export const RELATIONS = {
  Grandfather: -2,
  Grandmother: -2,
  Father: -1,
  Mother: -1,
  Spouse: 0,
  Son: 1,
  Daughter: 1,
  Grandson: 2,
  Granddaughter: 2,
  "Great grandson": 3,
  "Great granddaughter": 3,
} as const;
export type Relation = keyof typeof RELATIONS;
export const RELATION_NAMES = Object.keys(RELATIONS) as Relation[];

export function isRelation(r: string): r is Relation {
  return Object.prototype.hasOwnProperty.call(RELATIONS, r);
}

// personId links a member to someone loaded from the family-tree file.
export type Member = { name: string; email: string; phone: string; relation: Relation | ""; personId?: number };

// record: came from the family-tree file rather than from a response.
export type TreePerson = { name: string; tag: string; mine?: boolean; you?: boolean; record?: boolean };
export type TreeGeneration = { generation: number; label: string; people: TreePerson[] };
export type TreeBranch = { name: FamilyBranch; generations: TreeGeneration[] };

export function responderGeneration(connection: string | null | undefined): number | null {
  return CONNECTIONS.find((c) => c.value === connection)?.generation ?? null;
}

export function generationLabel(branch: string, generation: number): string {
  const d = generation - 2;
  const word =
    d === 1
      ? "children"
      : d === 2
        ? "grandchildren"
        : d === 3
          ? "great-grandchildren"
          : d === 4
            ? "great-great-grandchildren"
            : `${d - 2}× great-grandchildren`;
  return `${branch}'s ${word}`;
}

export type Response = {
  voterName: string;
  branch: string;
  connection: string | null;
  members: Member[];
  mine?: boolean;
};

export type PlacedPerson = TreePerson & { branch: FamilyBranch; generation: number };

/** Places a response's people on the tree. Anyone who can't be placed yet is returned in `unplaced`. */
export function placeResponse(r: Response, youLabel?: string) {
  const placed: PlacedPerson[] = [];
  const unplaced: TreePerson[] = [];
  if (!isFamilyBranch(r.branch)) return { placed, unplaced, friend: true };
  const g = responderGeneration(r.connection);
  const people: { p: TreePerson; gen: number | null }[] = [
    {
      p: { name: r.voterName || youLabel || "You", tag: youLabel ? "You" : "", you: !!youLabel, mine: r.mine },
      gen: g,
    },
    ...r.members.map((m) => ({
      p: {
        name: m.name || (m.relation ? `Your ${m.relation.toLowerCase()}` : "Unnamed"),
        tag: youLabel ? m.relation || "No relationship yet" : "",
        mine: r.mine,
      },
      gen: g !== null && m.relation ? g + RELATIONS[m.relation] : null,
    })),
  ];
  for (const { p, gen } of people) {
    if (gen !== null && gen > 2) placed.push({ ...p, branch: r.branch, generation: gen });
    else unplaced.push(p);
  }
  return { placed, unplaced, friend: false };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z\s'-]/g, "").replace(/\s+/g, " ").trim();

/** Groups placed people into branches and generations, merging the same name listed twice in one branch. */
export function buildTree(placed: PlacedPerson[]): TreeBranch[] {
  return FAMILY_BRANCHES.map((name) => {
    const seen = new Set<string>();
    const byGen = new Map<number, TreePerson[]>();
    for (const p of placed) {
      if (p.branch !== name) continue;
      const key = norm(p.name);
      // Earlier entries win, so pass the viewer's own response first.
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      byGen.set(p.generation, [...(byGen.get(p.generation) ?? []), p]);
    }
    const generations = [...byGen.keys()]
      .sort((a, b) => a - b)
      .map((generation) => ({
        generation,
        label: generationLabel(name, generation),
        people: byGen.get(generation)!.sort((a, b) => a.name.localeCompare(b.name)),
      }));
    return { name, generations };
  });
}

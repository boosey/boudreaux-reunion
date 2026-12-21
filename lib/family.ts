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

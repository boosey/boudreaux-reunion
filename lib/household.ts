import { z } from "zod";
import { RELATION_NAMES, type Member } from "./family";
import { BRANCHES, WEEKEND_SET } from "./weekends";

export const roles = [
  ...RELATION_NAMES,
  "Parent",
  "Adoptive parent",
  "Step-parent",
  "Child",
  "Adopted child",
  "Sibling",
  "Half-sibling",
  "Former spouse",
  "Partner",
  "Other",
  "Unsure",
];
export const parentRoles = [
  "Mother",
  "Father",
  "Parent",
  "Adoptive parent",
  "Step-parent",
];
export const unknown = "Not sure yet";
export const branches = [...BRANCHES, unknown];

const personSchema = z.object({
  id: z.string().min(1).max(80),
  ref: z.string().max(100),
  name: z.string().trim().min(1).max(100),
  maiden: z.string().trim().max(100),
  role: z.string().refine((v) => v === "Self" || roles.includes(v)),
  target: z.string().max(80),
  attending: z.boolean(),
  dead: z.boolean(),
  uncertain: z.boolean(),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(""), z.email().max(200)]),
  directory: z.boolean(),
  updates: z.boolean(),
  // Optional birth date (YYYY-MM-DD) for people added by a household.
  birth: z.union([z.literal(""), z.string().regex(/^(19|20)\d\d-\d\d-\d\d$/)]).optional(),
});
export type Person = z.infer<typeof personSchema>;
export type Match = {
  ref: string;
  name: string;
  maiden: string;
  dead: boolean;
  branch: string;
  relatives?: { ref: string; role: string }[];
  context: string;
};
export type Legacy = {
  household: Person[] | null;
  voter_name: string;
  voter_phone: string | null;
  user_email: string;
  members: Member[];
  party_names: string[];
  tree_person_id: number | null;
  branch: string;
  connection: string | null;
};
export function blank(id: string, role = "Self", target = ""): Person {
  return {
    id,
    role,
    target,
    name: "",
    maiden: "",
    ref: "",
    dead: false,
    attending: role === "Self",
    uncertain: false,
    email: "",
    phone: "",
    directory: false,
    updates: role === "Self",
  };
}
export function restore(b: Legacy | null): Person[] {
  if (b?.household?.length) return b.household;
  const me = blank("self");
  if (!b) return [me];
  const members = b.members?.length
    ? b.members
    : b.party_names
        .filter((n) => n !== b.voter_name)
        .map((name): Member => ({ name, relation: "", phone: "", email: "" }));
  return [
    {
      ...me,
      name: b.voter_name,
      email: b.user_email,
      phone: b.voter_phone || "",
      ref: b.tree_person_id ? "r" + b.tree_person_id : "",
      // Older responses never asked about updates, so don't opt them in.
      updates: false,
    },
    ...members.map((m, i) => ({
      ...blank("guest" + i, m.relation || "Other", me.id),
      name: m.name,
      email: m.email,
      phone: m.phone,
      attending: true,
      ref: m.personId ? "r" + m.personId : "",
    })),
  ];
}
export function describe(p: Person, people: Person[]) {
  return p.role === "Self"
    ? "Responder"
    : p.role + " of " + people.find((x) => x.id === p.target)?.name;
}
export const identity = (p: Person) => p.ref || "u" + p.id;
const date = z.string().refine((v) => WEEKEND_SET.has(v));
export const responseSchema = z.object({
  people: z.array(personSchema).min(1).max(100),
  branch: z.string().refine((v) => branches.includes(v)),
  connection: z.string().max(40),
  available: z.array(date).max(13),
  favorites: z.array(date).max(3),
  comment: z.string().trim().max(1000),
});
export type ResponseData = z.infer<typeof responseSchema>;
export function validate(d: ResponseData) {
  const ids = new Set<string>(),
    refs = new Set<string>();
  for (const [i, p] of d.people.entries()) {
    if (ids.has(p.id) || refs.has(identity(p)))
      return "Each person should appear only once.";
    if (
      i === 0
        ? p.role !== "Self" || p.target || p.dead
        : !ids.has(p.target) || p.role === "Self"
    )
      return "Check the relationships in your branch.";
    if (
      p.dead &&
      (p.attending || p.email || p.phone || p.directory || p.updates)
    )
      return "Remove contact and attendance details for deceased relatives.";
    ids.add(p.id);
    refs.add(identity(p));
  }
  const count = d.people.filter((p) => p.attending).length;
  if (count > 50) return "Include up to 50 attendees per response.";
  if (count && (!d.available.length || !d.favorites.length))
    return "Select a weekend and a favorite.";
  if (!count && d.available.length)
    return "Choose attendees before selecting dates.";
  if (
    d.favorites.some((f) => !d.available.includes(f)) ||
    new Set(d.favorites).size !== d.favorites.length ||
    new Set(d.available).size !== d.available.length
  )
    return "Check your weekend selections.";
}

// Follow only explicitly reported, confirmed parent relationships.
export function ancestry(people: Person[], person = people[0]): Person[][] {
  const parents = people.filter(
    (p) =>
      p.target === person.id && parentRoles.includes(p.role) && !p.uncertain,
  );
  if (!parents.length) return [[person]];
  return parents.flatMap((parent) =>
    ancestry(people, parent).map((path) => [...path, person]),
  );
}
export function sharing(people: Person[]) {
  const living = people.filter((p) => !p.dead);
  return {
    emails: Array.from(
      new Set(
        living
          .filter((p) => p.updates && p.email)
          .map((p) => p.email.toLowerCase()),
      ),
    ),
    directory: living
      .filter((p) => p.directory && (p.email || p.phone))
      .map((p) => [p.name, p.phone, p.email]),
  };
}

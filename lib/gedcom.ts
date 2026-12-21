// Reads a GEDCOM family-tree file (Ancestry, FamilySearch-certified programs
// such as RootsMagic, and most genealogy apps can export one) into a flat list
// of people with parent and spouse links. Runs in the browser before upload.

export type GedPerson = {
  ref: string; // the file's own id, like @I12@
  name: string;
  sex: "M" | "F" | "";
  birth: string; // as written in the file, e.g. "12 MAR 1931"
  death: string;
  dead: boolean;
  parents: string[]; // refs
  spouses: string[]; // refs
};

export type GedFile = { people: GedPerson[]; families: number };

type Node = { level: number; ref: string; tag: string; value: string; children: Node[] };

function parseLines(text: string): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const m = raw.trim().match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$/);
    if (!m) continue;
    const node: Node = { level: Number(m[1]), ref: m[2] ?? "", tag: m[3].toUpperCase(), value: m[4] ?? "", children: [] };
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
    if (stack.length) stack[stack.length - 1].children.push(node);
    else roots.push(node);
    stack.push(node);
  }
  return roots;
}

const child = (n: Node, tag: string) => n.children.find((c) => c.tag === tag);
const all = (n: Node, tag: string) => n.children.filter((c) => c.tag === tag);

function cleanName(value: string, n: Node): string {
  let name = value;
  if (!name.replace(/\//g, "").trim()) {
    const given = child(n, "GIVN")?.value ?? "";
    const surname = child(n, "SURN")?.value ?? "";
    name = `${given} ${surname}`;
  }
  return name.replace(/\//g, " ").replace(/\s+/g, " ").trim();
}

export function parseGedcom(text: string): GedFile {
  const roots = parseLines(text);
  const people = new Map<string, GedPerson>();
  const fams: { husb: string; wife: string; kids: string[] }[] = [];

  for (const r of roots) {
    if (r.tag === "INDI" && r.ref) {
      const nameNode = child(r, "NAME");
      const birt = child(r, "BIRT");
      const deat = child(r, "DEAT") ?? child(r, "BURI");
      const sex = (child(r, "SEX")?.value ?? "").trim().toUpperCase();
      people.set(r.ref, {
        ref: r.ref,
        name: nameNode ? cleanName(nameNode.value, nameNode) : "",
        sex: sex === "M" || sex === "F" ? sex : "",
        birth: (birt && child(birt, "DATE")?.value.trim()) || "",
        death: (deat && child(deat, "DATE")?.value.trim()) || "",
        dead: !!deat,
        parents: [],
        spouses: [],
      });
    } else if (r.tag === "FAM") {
      fams.push({
        husb: child(r, "HUSB")?.value.trim() ?? "",
        wife: child(r, "WIFE")?.value.trim() ?? "",
        kids: all(r, "CHIL").map((c) => c.value.trim()),
      });
    }
  }

  const link = (list: string[], ref: string) => {
    if (ref && people.has(ref) && !list.includes(ref)) list.push(ref);
  };
  for (const f of fams) {
    const h = people.get(f.husb);
    const w = people.get(f.wife);
    if (h) link(h.spouses, f.wife);
    if (w) link(w.spouses, f.husb);
    for (const k of f.kids) {
      const kid = people.get(k);
      if (!kid) continue;
      link(kid.parents, f.husb);
      link(kid.parents, f.wife);
    }
  }

  return { people: [...people.values()].filter((p) => p.name), families: fams.length };
}

export function birthYear(date: string): number | null {
  const m = date.match(/(\d{4})(?!.*\d{4})/);
  return m ? Number(m[1]) : null;
}

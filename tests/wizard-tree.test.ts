import test from "node:test";
import assert from "node:assert/strict";
import { blank, validate, type Match } from "../lib/household";
import { answerable, connectionOf, ensure, graph, line, subtree } from "../lib/wizard-tree";

// Jerry & Cherry -> John (married to Kelly) -> Zach
const rec = (ref: string, name: string, relatives: Match["relatives"], dead = false): Match => ({
  ref, name, maiden: "", dead, branch: "Jerry", relatives, context: "",
});
const records: Match[] = [
  rec("r4", "Jerry", [{ ref: "r5", role: "Spouse" }, { ref: "r3", role: "Child" }], true),
  rec("r5", "Cherry", [{ ref: "r4", role: "Spouse" }, { ref: "r3", role: "Child" }], true),
  rec("r3", "John", [{ ref: "r4", role: "Parent" }, { ref: "r5", role: "Parent" }, { ref: "r10", role: "Spouse" }, { ref: "r11", role: "Child" }]),
  rec("r10", "Kelly", [{ ref: "r3", role: "Spouse" }, { ref: "r11", role: "Child" }]),
  rec("r11", "Zach", [{ ref: "r3", role: "Parent" }, { ref: "r10", role: "Parent" }]),
  rec("r14", "Lynn", [{ ref: "r4", role: "Parent" }, { ref: "r5", role: "Parent" }]),
];

test("a grandchild added under an existing child links back to the responder", () => {
  let people = [{ ...blank("self"), ref: "r3", name: "John" }];
  const g = graph(records, people);
  assert.deepEqual([...line(g, "r3")].sort(), ["r10", "r11", "r3"]);
  const r = ensure(people, g, "r11");
  people = [...r.people, { ...blank("leo", "Child", r.id), name: "Leo" }];
  const zach = people.find((p) => p.ref === "r11")!;
  assert.equal(zach.role, "Child");
  assert.equal(zach.target, "self");
  const g2 = graph(records, people);
  assert.deepEqual(g2.get("uleo")!.parents, ["r11"]);
  const fam = subtree(g2, "r4")!;
  assert.equal(fam.children[0].children[0].children[0].node.name, "Leo");
  assert.equal(connectionOf(fam, "r3"), "child");
});

test("a sibling counted in the response gets a sibling relationship", () => {
  const people = [{ ...blank("self"), ref: "r3", name: "John" }];
  const r = ensure(people, graph(records, people), "r14");
  assert.equal(r.people[1].role, "Sibling");
});

test("someone new joins the tree as a child of an existing person", () => {
  const people = [
    { ...blank("self"), name: "Robyn" },
    { ...blank("p", "Parent", "self"), ref: "r4", name: "Jerry", dead: true, attending: false },
  ];
  const fam = subtree(graph(records, people), "r4");
  assert.equal(connectionOf(fam, "uself"), "child");
  assert.equal(
    validate({ people, branch: "Jerry", connection: "child", available: ["2027-03-05"], favorites: ["2027-03-05"], comment: "" }),
    undefined,
  );
});

test("a responder may answer for self, spouse, descendants and parents, not siblings", () => {
  const people = [{ ...blank("self"), ref: "r3", name: "John" }];
  const ok = answerable(graph(records, people), "r3");
  assert.deepEqual([...ok].sort(), ["r10", "r11", "r3", "r4", "r5"]);
  assert.equal(ok.has("r14"), false);
});

test("a descendant's spouse is counted through that descendant", () => {
  let people = [{ ...blank("self"), ref: "r4", name: "Jerry" }];
  const g = graph(records, people);
  assert.equal(answerable(g, "r4").has("r10"), true);
  const r = ensure(people, g, "r10");
  people = r.people;
  const kelly = people.find((p) => p.ref === "r10")!;
  assert.equal(kelly.role, "Spouse");
  assert.equal(people.find((p) => p.id === kelly.target)!.ref, "r3");
});

test("someone added as a couple's child can answer for both parents", () => {
  const people = [
    { ...blank("self", "", ""), name: "Robyn" },
    { ...blank("a1", "Parent", "self"), ref: "r4", name: "Jerry", attending: false },
  ];
  const ok = answerable(graph(records, people), "uself");
  assert.equal(ok.has("r4"), true);
  assert.equal(ok.has("r5"), true);
  assert.equal(ok.has("r14"), false);
});

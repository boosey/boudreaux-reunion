import test from "node:test";
import assert from "node:assert/strict";
import {
  ancestry,
  blank,
  restore,
  sharing,
  validate,
  responseSchema,
  type ResponseData,
} from "../lib/household";
import { buildChart, type ChartResponse } from "../lib/chart";

const susan = { ...blank("1"), name: "Susan" };
const robert = { ...blank("2", "Parent", "1"), name: "Robert", dead: true };
const irving = {
  ...blank("3", "Parent", "2"),
  name: "Irving",
  ref: "head-Irving",
};
const people = [susan, robert, irving];
const response: ResponseData = {
  people,
  branch: "Irving",
  connection: "grandchild",
  available: ["2027-03-05"],
  favorites: ["2027-03-05"],
  comment: "",
};
const row: ChartResponse = {
  household: people,
  branch: "Irving",
  connection: null,
  members: [],
  mine: false,
  treePersonId: null,
  voterName: susan.name,
};

test("adds missing generations and shares one father across households", () => {
  assert.deepEqual(ancestry(people), [[irving, robert, susan]]);
  const cousin = { ...blank("4"), name: "Joe" };
  const other = {
    ...row,
    household: [cousin, { ...robert, id: "5", ref: "u2", target: "4" }],
  };
  for (const input of [
    [row, other],
    [other, row],
  ]) {
    const chart = buildChart([], input);
    const fathers = chart.root.children.find(
      (c) => c.person.key === "head-Irving",
    )!.children;
    assert.equal(fathers.length, 1);
    assert.equal(fathers[0].person.dead, true);
    assert.ok(!fathers[0].person.responded);
    assert.deepEqual(fathers[0].children.map((c) => c.person.name).sort(), [
      "Joe",
      "Susan",
    ]);
  }
});
test("unconfirmed parents do not create confirmed chart links", () => {
  const proposed = [susan, { ...robert, uncertain: true }, irving];
  assert.deepEqual(ancestry(proposed), [[susan]]);
  assert.ok(
    buildChart([], [{ ...row, household: proposed }]).loose.some(
      (p) => p.name === "Susan",
    ),
  );
});
test("partial family histories and a decline do not require voting", () => {
  assert.equal(
    validate({
      ...response,
      people: [{ ...susan, attending: false }],
      branch: "Not sure yet",
      connection: "",
      available: [],
      favorites: [],
    }),
    undefined,
  );
  assert.equal(validate(response), undefined);
  assert.ok(
    validate({ ...response, people: [susan, { ...robert, attending: true }] }),
  );
  assert.ok(
    validate({ ...response, people: [susan, { ...robert, target: "2" }] }),
  );
  assert.ok(
    validate({
      ...response,
      people: [susan, robert, { ...irving, ref: "u2" }],
    }),
  );
  assert.ok(validate({ ...response, favorites: ["2027-04-02"] }));
  assert.ok(
    !responseSchema.safeParse({ ...response, available: ["2028-03-05"] })
      .success,
  );
});
test("directory and distribution permissions stay separate", () => {
  const p = { ...susan, email: "s@example.test", phone: "555", updates: true };
  const other = { ...susan, name: "Joe", phone: "444", directory: true };
  assert.deepEqual(
    sharing([
      p,
      { ...p, email: "S@example.test" },
      other,
      { ...robert, phone: "333", directory: true },
    ]),
    { directory: [["Joe", "444", ""]], emails: ["s@example.test"] },
  );
});
test("legacy ballots keep attendees without opting anyone into sharing", () => {
  const legacy = restore({
    household: null,
    user_email: "s@example.test",
    voter_name: "Susan",
    voter_phone: null,
    tree_person_id: 7,
    branch: "Irving",
    connection: "child",
    members: [],
    party_names: ["Jack"],
  });
  assert.equal(legacy[0].ref, "r7");
  assert.equal(legacy.filter((p) => p.attending).length, 2);
  assert.deepEqual(sharing(legacy), { directory: [], emails: [] });
});

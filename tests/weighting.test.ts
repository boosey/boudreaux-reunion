import { test } from "node:test";
import assert from "node:assert/strict";
import { grandchildren, parseWeight } from "../lib/weighting";
import { countOnce } from "../lib/count-once";

// Alex & Iola = 1, Jerry = 2, Robyn = 3 (r17), Emily = 4 (r13).
const gen = (id: number) => ({ 4: 2, 17: 3, 15: 3, 13: 4 })[id];

test("grandchildren are found by tree id, or as a child added under one of Alex and Iola's children", () => {
  const p = (id: string, ref: string, name: string, role: string, target = "", attending = true) => ({ id, ref, name, role, target, attending });
  assert.deepEqual(
    grandchildren(
      [
        p("a", "r17", "Robyn", "Self"),
        p("b", "", "David", "Spouse", "a"),
        p("c", "", "Blake", "Child", "a"),
        p("d", "r13", "Emily", "Sibling"),
        p("e", "r4", "Jerry", "Parent", "", false),
        p("f", "", "New cousin", "Child", "e"),
        p("g", "r15", "Brent", "Sibling", "", false),
      ],
      gen,
    ),
    ["Robyn", "New cousin"],
  );
});

test("weighted counts boost grandchildren but headcounts stay real", () => {
  const { counted, weighted } = countOnce(
    [
      { id: "x", voter: "Robyn", updated: "2", party_size: 2, coming: ["Robyn", "David"], boosted: ["Robyn"] },
      { id: "y", voter: "Old", updated: "1", party_size: 4, coming: null },
    ],
    1.25,
  );
  assert.equal(counted.get("x"), 2);
  assert.equal(weighted.get("x"), 2.25);
  assert.equal(weighted.get("y"), 4);
});

test("multiplier must be a number from 1 to 5", () => {
  assert.equal(parseWeight("1.25"), 1.25);
  assert.equal(parseWeight(" 2 "), 2);
  assert.equal(parseWeight("0.5"), null);
  assert.equal(parseWeight("abc"), null);
  assert.equal(parseWeight(""), null);
});

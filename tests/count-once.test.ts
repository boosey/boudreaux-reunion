import { test } from "node:test";
import assert from "node:assert/strict";
import { countOnce } from "../lib/count-once";

test("people in two responses count once, from the newest response", () => {
  const { counted, overlaps } = countOnce([
    { id: "a", voter: "Megan", updated: "2026-12-23T03:06", party_size: 3, coming: ["Megan A", "Blake A", "Townes A"] },
    { id: "b", voter: "Blake", updated: "2026-12-23T15:23", party_size: 3, coming: ["Blake A", "megan  a", "Townes A"] },
    { id: "c", voter: "Emily", updated: "2026-12-23T02:54", party_size: 2, coming: ["Emily B", "Nick D"] },
    { id: "d", voter: "Old", updated: "2026-12-20T00:00", party_size: 4, coming: null },
  ]);
  assert.equal(counted.get("a"), 0);
  assert.equal(counted.get("b"), 3);
  assert.equal(counted.get("c"), 2);
  assert.equal(counted.get("d"), 4);
  assert.equal(overlaps.length, 3);
  assert.deepEqual(overlaps[0].voters, ["Megan", "Blake"]);
  assert.equal(overlaps[0].used, "Blake");
});

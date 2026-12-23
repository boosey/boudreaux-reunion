import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCode } from "../lib/auth/server";

test("both codes ignore capitals", () => {
  process.env.SESSION_SECRET = "x".repeat(40);
  process.env.FAMILY_PASSCODE = "Bayou2027";
  process.env.ORGANIZER_PASSCODE = "Organizer-Passcode-123";
  assert.equal(checkCode("bayou2027"), "family");
  assert.equal(checkCode("BAYOU2027"), "family");
  assert.equal(checkCode("Bayou2027"), "family");
  assert.equal(checkCode("bayou2028"), "invalid");
  assert.equal(checkCode("Organizer-Passcode-123"), "organizer");
  assert.equal(checkCode("organizer-passcode-123"), "organizer");
  assert.equal(checkCode("ORGANIZER-PASSCODE-123"), "organizer");
});

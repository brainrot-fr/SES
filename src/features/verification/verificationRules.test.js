import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PHOTO_SIDE,
  isRateLimitError,
  parseRejectionReason,
  parseVerificationRequest,
  scaledSize,
} from "./verificationRules.js";

test("parses the request returned by create_verification_request", () => {
  assert.deepEqual(parseVerificationRequest([{ id: "a", code: "ABC123" }]), { id: "a", code: "ABC123" });
  assert.deepEqual(parseVerificationRequest({ id: "a", code: "ABC123" }), { id: "a", code: "ABC123" });
  assert.equal(parseVerificationRequest([]), null);
  assert.equal(parseVerificationRequest({ id: 1, code: "x" }), null);
});

test("unknown rejection reasons fall back to other", () => {
  assert.equal(parseRejectionReason("gender_mismatch"), "gender_mismatch");
  assert.equal(parseRejectionReason(null), "other");
  assert.equal(parseRejectionReason("anything"), "other");
});

test("recognises the server rate-limit error", () => {
  assert.equal(isRateLimitError({ message: "Verification request limit reached" }), true);
  assert.equal(isRateLimitError({ message: "Not signed in" }), false);
});

test("scales photos so the longest side fits the limit", () => {
  assert.deepEqual(scaledSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(scaledSize(4000, 3000), { width: MAX_PHOTO_SIDE, height: 960 });
  assert.deepEqual(scaledSize(3000, 4000), { width: 960, height: MAX_PHOTO_SIDE });
});

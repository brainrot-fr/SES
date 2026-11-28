import test from "node:test";
import assert from "node:assert/strict";
import {
  groupReportsByPost,
  isAllowedVerificationReason,
  profileGenderForAdmin,
} from "./helpers.js";

test("accepts only configured verification rejection reasons", () => {
  assert.equal(isAllowedVerificationReason("photo_unclear"), true);
  assert.equal(isAllowedVerificationReason("other"), true);
  assert.equal(isAllowedVerificationReason("spam"), false);
  assert.equal(isAllowedVerificationReason(null), false);
});

test("maps admin genders to profile genders", () => {
  assert.equal(profileGenderForAdmin("girl"), "female");
  assert.equal(profileGenderForAdmin("boy"), "male");
  assert.equal(profileGenderForAdmin(null), null);
});

test("groups reports by post with their reasons and post content", () => {
  const grouped = groupReportsByPost(
    [
      { post_id: "post-a", reason: "spam" },
      { post_id: "post-a", reason: "inappropriate" },
      { post_id: "post-b", reason: "harassment" },
      { post_id: "deleted-post", reason: "spam" },
    ],
    [
      { id: "post-a", body: "First post", media_url: null },
      { id: "post-b", body: "Second post", media_url: "https://media.example/image" },
    ],
  );

  assert.deepEqual(grouped, [
    {
      post_id: "post-a",
      report_count: 2,
      reasons: ["spam", "inappropriate"],
      body: "First post",
      media_url: null,
    },
    {
      post_id: "post-b",
      report_count: 1,
      reasons: ["harassment"],
      body: "Second post",
      media_url: "https://media.example/image",
    },
  ]);
});

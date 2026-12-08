import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { destroyCloudinaryAsset, getCloudinaryAssetFromUrl } from "./cloudinary.js";

test("extracts image public IDs from Cloudinary URLs", () => {
  assert.deepEqual(
    getCloudinaryAssetFromUrl(
      "https://res.cloudinary.com/musaddiqeen/image/upload/v1730000000/profiles/user/avatar.webp",
      "musaddiqeen",
    ),
    { publicId: "profiles/user/avatar", resourceType: "image" },
  );
});

test("extracts public IDs after transformations and versions", () => {
  assert.deepEqual(
    getCloudinaryAssetFromUrl(
      "https://res.cloudinary.com/musaddiqeen/video/upload/c_fill,w_80/v1730000000/posts/reel.mp4",
      "musaddiqeen",
    ),
    { publicId: "posts/reel", resourceType: "video" },
  );
});

test("extracts public IDs from authenticated delivery URLs", () => {
  assert.deepEqual(
    getCloudinaryAssetFromUrl(
      "https://res.cloudinary.com/musaddiqeen/image/authenticated/s--signature--/v1730000000/musaddiqeen-posts/female/user/post.webp",
      "musaddiqeen",
    ),
    { publicId: "musaddiqeen-posts/female/user/post", resourceType: "image" },
  );
});

test("ignores non-Cloudinary URLs and URLs from another cloud", () => {
  assert.equal(getCloudinaryAssetFromUrl("https://example.com/avatar.jpg", "musaddiqeen"), null);
  assert.equal(
    getCloudinaryAssetFromUrl("https://res.cloudinary.com/other/image/upload/a.jpg", "musaddiqeen"),
    null,
  );
});

test("accepts already-removed assets for safe retries", async () => {
  let request;
  await destroyCloudinaryAsset(
    { publicId: "posts/reel", resourceType: "video" },
    { cloudName: "musaddiqeen", apiKey: "key", apiSecret: "secret" },
    async (url, options) => {
      request = { url, options };
      return Response.json({ result: "not found" });
    },
  );

  assert.equal(request.url, "https://api.cloudinary.com/v1_1/musaddiqeen/video/destroy");
  assert.equal(request.options.method, "POST");
  assert.equal(
    new URLSearchParams(request.options.body).get("public_id"),
    "posts/reel",
  );
  assert.equal(new URLSearchParams(request.options.body).get("api_key"), "key");
  assert.equal(new URLSearchParams(request.options.body).get("type"), "authenticated");
  assert.equal(new URLSearchParams(request.options.body).get("invalidate"), "true");
  const form = new URLSearchParams(request.options.body);
  const expectedSignature = createHash("sha1")
    .update(
      `invalidate=true&public_id=posts/reel&timestamp=${form.get("timestamp")}&type=authenticatedsecret`,
    )
    .digest("hex");
  assert.equal(form.get("signature"), expectedSignature);
});

test("treats a not-found response as success even when Cloudinary uses HTTP 404", async () => {
  await assert.doesNotReject(
    destroyCloudinaryAsset(
      { publicId: "posts/reel", resourceType: "video" },
      { cloudName: "musaddiqeen", apiKey: "key", apiSecret: "secret" },
      async () => Response.json({ result: "not found" }, { status: 404 }),
    ),
  );
});

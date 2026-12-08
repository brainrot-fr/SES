import assert from "node:assert/strict";
import test from "node:test";
import { createSignedMediaLoader, signedMediaKey } from "./signedMedia.js";
import { isAuthenticatedCloudinaryUrl, isUploadSignature } from "./cloudinaryUpload.js";

const POST_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

function manualLoader(responses) {
  const calls = [];
  let flush;
  const loader = createSignedMediaLoader({
    requestBatch: async (items) => {
      calls.push(items);
      return responses(items);
    },
    schedule: (callback) => {
      flush = callback;
    },
  });
  return { loader, calls, flush: () => flush() };
}

test("batches same-tick requests into one call and caches the result", async () => {
  const post = { kind: "post", id: POST_ID, variant: "image_full" };
  const avatar = { kind: "avatar", userId: USER_ID, variant: "avatar" };
  const { loader, calls, flush } = manualLoader((items) =>
    Object.fromEntries(items.map((item) => [signedMediaKey(item), `https://signed/${signedMediaKey(item)}`])));

  const results = Promise.all([loader.load(post, "a"), loader.load(avatar, "b"), loader.load(post, "a")]);
  await flush();
  assert.deepEqual(await results, [
    `https://signed/post:${POST_ID}:image_full`,
    `https://signed/avatar:${USER_ID}:avatar`,
    `https://signed/post:${POST_ID}:image_full`,
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].length, 2);
  assert.equal(loader.getCached(post, "a"), `https://signed/post:${POST_ID}:image_full`);
  assert.equal(loader.getCached(post, "changed"), null);
});

test("resolves to null when signing fails or a link is missing", async () => {
  const item = { kind: "post", id: POST_ID, variant: "video" };
  const { loader, flush } = manualLoader(() => {
    throw new Error("offline");
  });
  const originalError = console.error;
  console.error = () => {};
  try {
    const result = loader.load(item);
    await flush();
    assert.equal(await result, null);
    assert.equal(loader.getCached(item), null);
  } finally {
    console.error = originalError;
  }
});

test("recognises private Cloudinary URLs", () => {
  assert.equal(isAuthenticatedCloudinaryUrl("https://res.cloudinary.com/demo/image/authenticated/s--x--/v1/a.jpg"), true);
  assert.equal(isAuthenticatedCloudinaryUrl("https://res.cloudinary.com/demo/image/upload/v1/a.jpg"), false);
  assert.equal(isAuthenticatedCloudinaryUrl("https://example.com/authenticated/a.jpg"), false);
  assert.equal(isAuthenticatedCloudinaryUrl(null), false);
});

test("validates the upload signature from the edge function", () => {
  const signature = {
    cloudName: "demo",
    apiKey: "123",
    timestamp: 1,
    signature: "abc",
    uploadPreset: "preset_image_male",
    folder: `posts/male/${USER_ID}`,
    type: "authenticated",
    resourceType: "image",
  };
  assert.equal(isUploadSignature(signature, "image"), true);
  assert.equal(isUploadSignature(signature, "video"), false);
  assert.equal(isUploadSignature({ ...signature, cloudName: "../evil" }, "image"), false);
  assert.equal(isUploadSignature(null, "image"), false);
});

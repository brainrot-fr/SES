import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  getCloudinaryUploadFolder,
  getCloudinaryUploadPreset,
  isCloudinaryPublicIdInUserFolder,
} from "./cloudinary-helpers.js";

Deno.test("builds gender-specific Cloudinary presets", () => {
  assertEquals(
    getCloudinaryUploadPreset("image", "female"),
    "musaddiqeen_image_female",
  );
  assertEquals(getCloudinaryUploadPreset("video", "male"), "musaddiqeen_video_male");
  assertThrows(() => getCloudinaryUploadPreset("raw", "male"), TypeError);
});

Deno.test("builds and validates the caller's upload folder", () => {
  const folder = getCloudinaryUploadFolder("female", "user-123");
  assertEquals(folder, "musaddiqeen-posts/female/user-123");
  assertEquals(
    isCloudinaryPublicIdInUserFolder(
      `${folder}/post/image`,
      "female",
      "user-123",
    ),
    true,
  );
  assertEquals(
    isCloudinaryPublicIdInUserFolder(
      "musaddiqeen-posts/male/user-123/post/image",
      "female",
      "user-123",
    ),
    false,
  );
});

Deno.test("rejects path traversal and empty Cloudinary public ID segments", () => {
  assertEquals(
    isCloudinaryPublicIdInUserFolder(
      "musaddiqeen-posts/female/user-123/../other",
      "female",
      "user-123",
    ),
    false,
  );
  assertEquals(
    isCloudinaryPublicIdInUserFolder(
      "musaddiqeen-posts/female/user-123/./image",
      "female",
      "user-123",
    ),
    false,
  );
  assertEquals(
    isCloudinaryPublicIdInUserFolder(
      "musaddiqeen-posts/female/user-123/post//image",
      "female",
      "user-123",
    ),
    false,
  );
  assertThrows(() => getCloudinaryUploadFolder("female", "../user"), TypeError);
});

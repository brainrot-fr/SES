import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  getDeliveryVariant,
  parseCloudinaryAssetUrl,
  parseDeliveryItems,
} from "./cloudinary-delivery.js";

const postId = "c0a80123-4567-489a-8bcd-0123456789ab";
const avatarUserId = "d0a80123-4567-489a-8bcd-0123456789ab";

Deno.test("allows only the fixed delivery variant whitelist", () => {
  assertEquals(getDeliveryVariant("image_full"), {
    resourceType: "image",
    transformation: "w_1080,f_auto,q_auto",
  });
  assertEquals(getDeliveryVariant("video"), { resourceType: "video" });
  assertThrows(() => getDeliveryVariant("w_9999"), TypeError);
  assertThrows(() => getDeliveryVariant(""), TypeError);
});

Deno.test("accepts up to 30 delivery items and rejects larger batches", () => {
  const item = { kind: "post", id: postId, variant: "image_full" };
  assertEquals(parseDeliveryItems({ items: Array(30).fill(item) }).length, 30);
  assertThrows(
    () => parseDeliveryItems({ items: Array(31).fill(item) }),
    RangeError,
  );
});

Deno.test("validates the kind-specific item shape", () => {
  assertEquals(
    parseDeliveryItems({
      items: [{ kind: "avatar", userId: avatarUserId, variant: "avatar" }],
    }),
    [{ kind: "avatar", userId: avatarUserId, variant: "avatar" }],
  );
  assertThrows(
    () =>
      parseDeliveryItems({
        items: [{
          kind: "avatar",
          userId: avatarUserId,
          variant: "image_full",
        }],
      }),
    TypeError,
  );
});

Deno.test("parses only authenticated Cloudinary asset URLs", () => {
  assertEquals(
    parseCloudinaryAssetUrl(
      "https://res.cloudinary.com/musaddiqeen/image/authenticated/s--signature--/v1730000000/profiles/user/avatar.webp",
      "musaddiqeen",
    ),
    {
      publicId: "profiles/user/avatar",
      resourceType: "image",
      format: "webp",
      version: 1730000000,
    },
  );
  assertEquals(
    parseCloudinaryAssetUrl(
      "https://res.cloudinary.com/musaddiqeen/image/upload/v1730000000/profiles/user/avatar.webp",
      "musaddiqeen",
    ),
    null,
  );
});

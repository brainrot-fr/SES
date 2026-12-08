const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DELIVERY_VARIANTS = Object.freeze({
  image_full: { resourceType: "image", transformation: "w_1080,f_auto,q_auto" },
  image_thumb: {
    resourceType: "image",
    transformation: "c_fill,w_256,h_256,f_auto,q_auto",
  },
  avatar: {
    resourceType: "image",
    transformation: "c_fill,w_256,h_256,f_auto,q_auto",
  },
  video: { resourceType: "video" },
  video_poster: {
    resourceType: "video",
    transformation: "so_0,f_jpg,q_auto,w_540",
  },
});

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value, expected) {
  return Object.keys(value).length === expected.length &&
    expected.every((key) => Object.hasOwn(value, key));
}

export function getDeliveryVariant(variant) {
  if (
    typeof variant !== "string" ||
    !Object.hasOwn(DELIVERY_VARIANTS, variant)
  ) {
    throw new TypeError("Unsupported Cloudinary delivery variant.");
  }
  return DELIVERY_VARIANTS[variant];
}

export function parseDeliveryItems(body) {
  if (!isRecord(body) || !Array.isArray(body.items)) {
    throw new TypeError("Expected an items array.");
  }
  if (body.items.length > 30) {
    throw new RangeError("A maximum of 30 items is allowed.");
  }

  return body.items.map((item) => {
    if (!isRecord(item) || typeof item.variant !== "string") {
      throw new TypeError("Invalid delivery item.");
    }

    getDeliveryVariant(item.variant);
    if (
      item.kind === "post" &&
      hasExactKeys(item, ["kind", "id", "variant"]) &&
      typeof item.id === "string" &&
      UUID_PATTERN.test(item.id) &&
      item.variant !== "avatar"
    ) {
      return { kind: "post", id: item.id, variant: item.variant };
    }
    if (
      item.kind === "avatar" &&
      hasExactKeys(item, ["kind", "userId", "variant"]) &&
      typeof item.userId === "string" &&
      UUID_PATTERN.test(item.userId) &&
      item.variant === "avatar"
    ) {
      return { kind: "avatar", userId: item.userId, variant: item.variant };
    }
    throw new TypeError("Invalid delivery item.");
  });
}

export function parseCloudinaryAssetUrl(value, cloudName) {
  if (typeof value !== "string" || !cloudName) return null;

  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.host !== "res.cloudinary.com"
  ) return null;

  const segments = url.pathname.split("/").filter(Boolean);
  if (
    segments.length < 6 ||
    segments[0] !== cloudName ||
    (segments[1] !== "image" && segments[1] !== "video") ||
    segments[2] !== "authenticated"
  ) return null;

  const versionIndex = segments.findIndex((segment) => /^v\d+$/.test(segment));
  if (versionIndex < 0 || versionIndex === segments.length - 1) return null;

  const assetSegments = segments.slice(versionIndex + 1);
  const lastSegment = assetSegments[assetSegments.length - 1];
  const extensionIndex = lastSegment.lastIndexOf(".");
  if (extensionIndex <= 0 || extensionIndex === lastSegment.length - 1) {
    return null;
  }

  const format = lastSegment.slice(extensionIndex + 1);
  if (!/^[a-z0-9]+$/i.test(format)) return null;
  assetSegments[assetSegments.length - 1] = lastSegment.slice(
    0,
    extensionIndex,
  );

  return {
    publicId: assetSegments.join("/"),
    resourceType: segments[1],
    format,
    version: Number(segments[versionIndex].slice(1)),
  };
}

export function isSafeCloudinaryValue(value) {
  return typeof value === "string" &&
    value.length > 0 &&
    /^[a-z0-9][a-z0-9_+-]*$/i.test(value);
}

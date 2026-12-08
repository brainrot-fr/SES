const RESOURCE_TYPES = new Set(["image", "video"]);
const GENDERS = new Set(["female", "male"]);

export function getCloudinaryUploadPreset(resourceType, gender) {
  if (!RESOURCE_TYPES.has(resourceType) || !GENDERS.has(gender)) {
    throw new TypeError("Unsupported Cloudinary upload type or gender.");
  }
  return `musaddiqeen_${resourceType}_${gender}`;
}

export function getCloudinaryUploadFolder(gender, userId) {
  if (
    !GENDERS.has(gender) ||
    typeof userId !== "string" ||
    !userId ||
    userId.includes("/") ||
    userId.includes("\\") ||
    userId === "." ||
    userId === ".."
  ) {
    throw new TypeError("Invalid Cloudinary upload folder.");
  }
  return `musaddiqeen-posts/${gender}/${userId}`;
}

export function isCloudinaryPublicIdInUserFolder(publicId, gender, userId) {
  if (typeof publicId !== "string") return false;

  let folder;
  try {
    folder = getCloudinaryUploadFolder(gender, userId);
  } catch {
    return false;
  }

  const prefix = `${folder}/`;
  if (!publicId.startsWith(prefix)) return false;
  const pathSegments = publicId.slice(prefix.length).split("/");
  return pathSegments.length > 0 &&
    pathSegments.every((segment) =>
      segment && segment !== "." && segment !== ".." && !segment.includes("\\")
    );
}

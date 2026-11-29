import en from "../../i18n/en";
import { friendlyError, type ErrorTranslator } from "../friendlyError";
import { supabase } from "../supabase";
import type {
  MediaFile,
  MediaResourceType,
  SignedMediaItem,
  SignedMediaUrls,
  UploadedMedia,
} from "./types";

const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
const DELIVERY_BATCH_SIZE = 30;
const SIGNED_URL_TTL_MS = 30 * 60 * 1000;

const englishTranslator: ErrorTranslator = (key) => en[key];

type TranslationKey = keyof typeof en;
type MediaErrorKey =
  | "mediaFileInvalid"
  | "socialMediaUnsupportedType"
  | "socialImageTooLarge"
  | "socialVideoTooLarge"
  | "mediaUploadFailed"
  | "mediaDeliveryFailed"
  | "mediaDeleteFailed";

class MediaClientError extends Error {
  constructor(readonly translationKey: MediaErrorKey) {
    super(translationKey);
    this.name = "MediaClientError";
  }
}

type UploadOptions = {
  resourceType: MediaResourceType;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
  t?: ErrorTranslator;
};

type UploadSignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  uploadPreset: string;
  folder: string;
  type: string;
  resourceType: MediaResourceType;
};

type CloudinaryUploadResponse = {
  public_id: string;
  resource_type: MediaResourceType;
  format: string;
  width: number;
  height: number;
  bytes: number;
  version: number;
  secure_url: string;
};

type CachedSignedUrl = { url: string; expiresAt: number };
const signedUrlCache = new Map<string, CachedSignedUrl>();
const inFlightSignedUrls = new Map<string, Promise<string | null>>();
let cacheGeneration = 0;
let currentAuthUserId: string | null | undefined;

supabase.auth.onAuthStateChange((_event, session) => {
  const nextUserId = session?.user?.id ?? null;
  if (currentAuthUserId !== nextUserId) clearSignedMediaUrlCache();
  currentAuthUserId = nextUserId;
});

const imageMimeTypes = new Set([
  "image/avif",
  "image/gif",
  "image/heic",
  "image/heif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const videoMimeTypes = new Set([
  "video/3gpp",
  "video/3gpp2",
  "video/mp4",
  "video/mpeg",
  "video/quicktime",
  "video/webm",
]);
const imageExtensions = new Set(["avif", "gif", "heic", "heif", "jpeg", "jpg", "png", "webp"]);
const videoExtensions = new Set(["3gp", "3g2", "m4v", "mov", "mp4", "mpeg", "mpg", "webm"]);

function mediaErrorMessage(
  error: unknown,
  t: ErrorTranslator,
  fallback: TranslationKey,
): string {
  if (error instanceof MediaClientError) return t(error.translationKey);
  return friendlyError(error, t, fallback);
}

function getFileExtension(file: MediaFile): string {
  const name = file.name || file.fileName || file.uri;
  const withoutQuery = name.split(/[?#]/, 1)[0];
  return withoutQuery.split(".").pop()?.toLowerCase() ?? "";
}

function validateMediaFile(file: MediaFile, resourceType: MediaResourceType): void {
  if (!file || typeof file.uri !== "string" || file.uri.length === 0) {
    throw new MediaClientError("mediaFileInvalid");
  }

  const size = file.size ?? file.fileSize;
  if (typeof size !== "number" || !Number.isFinite(size) || size < 0) {
    throw new MediaClientError("mediaFileInvalid");
  }
  const maxBytes = resourceType === "image" ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;
  if (size > maxBytes) {
    throw new MediaClientError(
      resourceType === "image" ? "socialImageTooLarge" : "socialVideoTooLarge",
    );
  }

  const mimeType = (file.mimeType || file.type || "").toLowerCase();
  const extension = getFileExtension(file);
  const supportedMimeTypes = resourceType === "image" ? imageMimeTypes : videoMimeTypes;
  const supportedExtensions =
    resourceType === "image" ? imageExtensions : videoExtensions;
  const mimeMatches = mimeType
    ? supportedMimeTypes.has(mimeType) ||
      mimeType === resourceType
    : false;
  const extensionMatches = supportedExtensions.has(extension);
  if (!(mimeMatches || ((!mimeType || mimeType === resourceType) && extensionMatches))) {
    throw new MediaClientError("socialMediaUnsupportedType");
  }
}

function isUploadSignature(value: unknown): value is UploadSignature {
  if (!value || typeof value !== "object") return false;
  const signature = value as Record<string, unknown>;
  return (
    typeof signature.cloudName === "string" &&
    typeof signature.apiKey === "string" &&
    typeof signature.timestamp === "number" &&
    typeof signature.signature === "string" &&
    typeof signature.uploadPreset === "string" &&
    typeof signature.folder === "string" &&
    typeof signature.type === "string" &&
    (signature.resourceType === "image" || signature.resourceType === "video")
  );
}

function getUploadResult(
  value: CloudinaryUploadResponse,
  resourceType: MediaResourceType,
): UploadedMedia {
  if (
    !value ||
    typeof value.public_id !== "string" ||
    value.resource_type !== resourceType ||
    typeof value.format !== "string" ||
    !Number.isFinite(value.width) ||
    !Number.isFinite(value.height) ||
    !Number.isFinite(value.bytes) ||
    !Number.isFinite(value.version) ||
    typeof value.secure_url !== "string" ||
    !value.secure_url.startsWith("https://")
  ) {
    throw new MediaClientError("mediaUploadFailed");
  }
  return {
    publicId: value.public_id,
    resourceType: value.resource_type,
    format: value.format,
    width: value.width,
    height: value.height,
    bytes: value.bytes,
    version: value.version,
    secureUrl: value.secure_url,
  };
}

function getFileName(file: MediaFile): string {
  if (file.name || file.fileName) return file.name || file.fileName || "upload";
  const extension = getFileExtension(file);
  return `upload.${extension || (file.mimeType || file.type || "").split("/").pop() || "bin"}`;
}

function getUploadMimeType(file: MediaFile, resourceType: MediaResourceType): string {
  const mimeType = file.mimeType || file.type || "";
  if (mimeType.includes("/")) return mimeType;
  const extension = getFileExtension(file);
  if (resourceType === "image") {
    return extension === "jpg" ? "image/jpeg" : `image/${extension}`;
  }
  if (extension === "mov") return "video/quicktime";
  if (extension === "3gp") return "video/3gpp";
  if (extension === "3g2") return "video/3gpp2";
  return `video/${extension}`;
}

function uploadToCloudinary(
  signature: UploadSignature,
  file: MediaFile,
  options: UploadOptions,
): Promise<UploadedMedia> {
  const formData = new FormData();
  const uploadFile = {
    uri: file.uri,
    name: getFileName(file),
    type: getUploadMimeType(file, options.resourceType),
  };
  const nativeFormData = formData as FormData & {
    append(name: string, value: { uri: string; name?: string; type?: string }): void;
  };
  nativeFormData.append("file", uploadFile);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("upload_preset", signature.uploadPreset);
  formData.append("folder", signature.folder);
  formData.append("type", signature.type);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", onSignalAbort);
      callback();
    };
    const onSignalAbort = () => {
      xhr.abort();
      finish(() => reject(new MediaClientError("mediaUploadFailed")));
    };

    if (options.signal?.aborted) {
      finish(() => reject(new MediaClientError("mediaUploadFailed")));
      return;
    }

    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${signature.cloudName}/${options.resourceType}/upload`,
    );
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        const error = xhr.status === 429
          ? Object.assign(new Error("Rate limited"), { status: xhr.status })
          : new MediaClientError("mediaUploadFailed");
        finish(() => reject(error));
        return;
      }

      let response: CloudinaryUploadResponse;
      try {
        response = JSON.parse(xhr.responseText) as CloudinaryUploadResponse;
      } catch {
        finish(() => reject(new MediaClientError("mediaUploadFailed")));
        return;
      }
      try {
        const result = getUploadResult(response, options.resourceType);
        finish(() => resolve(result));
      } catch (error) {
        finish(() => reject(error));
      }
    };
    xhr.onerror = () => {
      finish(() => reject(new Error("Network request failed")));
    };
    xhr.onabort = () => {
      finish(() => reject(new MediaClientError("mediaUploadFailed")));
    };
    options.signal?.addEventListener("abort", onSignalAbort, { once: true });
    xhr.send(formData);
  });
}

export async function uploadMedia(
  file: MediaFile,
  options: UploadOptions,
): Promise<UploadedMedia> {
  const t = options.t || englishTranslator;
  try {
    validateMediaFile(file, options.resourceType);
    if (options.signal?.aborted) {
      throw new MediaClientError("mediaUploadFailed");
    }

    const { data, error } = await supabase.functions.invoke(
      "cloudinary-sign-upload",
      { body: { resourceType: options.resourceType } },
    );
    if (error) throw error;
    if (!isUploadSignature(data) || data.resourceType !== options.resourceType) {
      throw new MediaClientError("mediaUploadFailed");
    }
    return await uploadToCloudinary(data, file, options);
  } catch (error) {
    throw new Error(mediaErrorMessage(error, t, "mediaUploadFailed"));
  }
}

export function signedMediaKey(item: SignedMediaItem): string {
  return item.kind === "post"
    ? `post:${item.id}:${item.variant}`
    : `avatar:${item.userId}:${item.variant}`;
}

function uniqueMediaItems(items: SignedMediaItem[]): SignedMediaItem[] {
  const unique = new Map<string, SignedMediaItem>();
  for (const item of items) unique.set(signedMediaKey(item), item);
  return [...unique.values()];
}

async function requestDeliveryBatch(
  items: SignedMediaItem[],
): Promise<SignedMediaUrls> {
  const { data, error } = await supabase.functions.invoke(
    "cloudinary-sign-delivery",
    { body: { items } },
  );
  if (error) throw error;
  if (
    !data ||
    typeof data !== "object" ||
    !("urls" in data) ||
    !data.urls ||
    typeof data.urls !== "object"
  ) {
    throw new MediaClientError("mediaDeliveryFailed");
  }
  return data.urls as SignedMediaUrls;
}

function getCachedUrl(key: string): string | undefined {
  const cached = signedUrlCache.get(key);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    signedUrlCache.delete(key);
    return undefined;
  }
  return cached.url;
}

export async function fetchSignedMediaUrls(
  items: SignedMediaItem[],
  options: { force?: boolean } = {},
): Promise<SignedMediaUrls> {
  const requestGeneration = cacheGeneration;
  const uniqueItems = uniqueMediaItems(items);
  const urls: SignedMediaUrls = {};
  const unresolved: SignedMediaItem[] = [];

  for (const item of uniqueItems) {
    const key = signedMediaKey(item);
    const cachedUrl = options.force ? undefined : getCachedUrl(key);
    if (cachedUrl) {
      urls[key] = cachedUrl;
      continue;
    }
    if (!options.force) {
      const currentRequest = inFlightSignedUrls.get(key);
      if (currentRequest) {
        unresolved.push(item);
        continue;
      }
    }
    unresolved.push(item);
  }

  const waiting: Promise<void>[] = [];
  const itemsToRequest: SignedMediaItem[] = [];
  for (const item of unresolved) {
    const key = signedMediaKey(item);
    if (!options.force) {
      const currentRequest = inFlightSignedUrls.get(key);
      if (currentRequest) {
        waiting.push(
          currentRequest.then((url) => {
            if (url) urls[key] = url;
          }),
        );
        continue;
      }
    }
    itemsToRequest.push(item);
  }

  for (let offset = 0; offset < itemsToRequest.length; offset += DELIVERY_BATCH_SIZE) {
    const batch = itemsToRequest.slice(offset, offset + DELIVERY_BATCH_SIZE);
    const batchRequest = requestDeliveryBatch(batch);
    for (const item of batch) {
      const key = signedMediaKey(item);
      let itemRequest: Promise<string | null>;
      itemRequest = batchRequest
        .then((response) => {
          const url = response[key];
          if (typeof url !== "string") return null;
          if (cacheGeneration !== requestGeneration) return null;
          signedUrlCache.set(key, {
            url,
            expiresAt: Date.now() + SIGNED_URL_TTL_MS,
          });
          return url;
        })
        .finally(() => {
          if (inFlightSignedUrls.get(key) === itemRequest) {
            inFlightSignedUrls.delete(key);
          }
        });
      inFlightSignedUrls.set(key, itemRequest);
      waiting.push(
        itemRequest.then((url) => {
          if (url) urls[key] = url;
        }),
      );
    }
  }

  await Promise.all(waiting);
  return urls;
}

export async function deleteUploadedMedia(
  media: Pick<UploadedMedia, "publicId" | "resourceType">,
  t: ErrorTranslator = englishTranslator,
): Promise<void> {
  const { error } = await supabase.functions.invoke("delete-post-media", {
    body: { publicId: media.publicId, resourceType: media.resourceType },
  });
  if (error) {
    throw new Error(mediaErrorMessage(error, t, "mediaDeleteFailed"));
  }
}

export function clearSignedMediaUrlCache(): void {
  cacheGeneration += 1;
  signedUrlCache.clear();
  inFlightSignedUrls.clear();
}

export const signedMediaUrlCacheDurationMs = SIGNED_URL_TTL_MS;

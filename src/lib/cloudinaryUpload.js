const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export class MediaValidationError extends Error {}

export function validateMediaFile(file) {
  const isImage = file?.type.startsWith("image/");
  const isVideo = file?.type.startsWith("video/");

  if (!isImage && !isVideo) {
    throw new MediaValidationError("unsupportedType");
  }
  if (isImage && file.size > MAX_IMAGE_BYTES) {
    throw new MediaValidationError("imageTooLarge");
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    throw new MediaValidationError("videoTooLarge");
  }
}

let requestUploadSignature = async (resourceType) => {
  const { supabase } = await import("@/lib/supabaseClient");
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data, error } = await supabase.functions.invoke("cloudinary-sign-upload", {
    body: { resourceType },
  });
  if (error) throw error;
  return data;
};

/** Test hook: replace how upload signatures are requested. */
export function setUploadSignatureRequester(requester) {
  requestUploadSignature = requester;
}

export function isUploadSignature(value, resourceType) {
  return Boolean(value)
    && typeof value === "object"
    && typeof value.cloudName === "string"
    && /^[a-z0-9_-]+$/i.test(value.cloudName)
    && typeof value.apiKey === "string"
    && typeof value.timestamp === "number"
    && typeof value.signature === "string"
    && typeof value.uploadPreset === "string"
    && typeof value.folder === "string"
    && typeof value.type === "string"
    && value.resourceType === resourceType;
}

export function buildSignedUploadForm(file, signature) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", signature.apiKey);
  formData.append("timestamp", String(signature.timestamp));
  formData.append("signature", signature.signature);
  formData.append("upload_preset", signature.uploadPreset);
  formData.append("folder", signature.folder);
  formData.append("type", signature.type);
  return formData;
}

/**
 * Uploads a photo or video for the signed-in, approved member.
 * The cloudinary-sign-upload edge function picks the preset and folder
 * (by media type and the member's gender) and signs the request, so the
 * Cloudinary API secret never ships in the app.
 */
export async function uploadPostMedia(file, { onProgress, signal } = {}) {
  if (!file || !/^(image|video)\//.test(file.type)) {
    throw new MediaValidationError("unsupportedType");
  }
  validateMediaFile(file);
  if (signal?.aborted) {
    throw signal.reason ?? new DOMException("Upload cancelled.", "AbortError");
  }

  const resourceType = file.type.startsWith("video/") ? "video" : "image";
  const signature = await requestUploadSignature(resourceType);
  if (!isUploadSignature(signature, resourceType)) {
    throw new Error("Could not get permission to upload media.");
  }
  const formData = buildSignedUploadForm(file, signature);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const cleanupSignal = () => signal?.removeEventListener("abort", abortUpload);
    const abortUpload = () => xhr.abort();
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Upload cancelled.", "AbortError"));
      return;
    }
    signal?.addEventListener("abort", abortUpload, { once: true });
    xhr.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/${resourceType}/upload`,
    );
    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onerror = () => {
      cleanupSignal();
      reject(new Error("Network error while uploading media."));
    };
    xhr.onabort = () => {
      cleanupSignal();
      reject(signal?.reason ?? new DOMException("Upload cancelled.", "AbortError"));
    };
    xhr.onload = () => {
      cleanupSignal();
      let result;
      try {
        result = JSON.parse(xhr.responseText);
      } catch {
        reject(new Error("Cloudinary returned an unexpected response."));
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const detail = result?.error?.message || `Cloudinary returned HTTP ${xhr.status}.`;
        reject(new Error(`Cloudinary upload failed: ${detail}`));
        return;
      }

      if (!result.secure_url || !result.public_id) {
        reject(new Error("Cloudinary upload succeeded without returning a secure media URL."));
        return;
      }

      resolve({
        url: result.secure_url,
        publicId: result.public_id,
        resourceType: result.resource_type,
        format: result.format ?? null,
        width: result.width ?? null,
        height: result.height ?? null,
        bytes: result.bytes ?? null,
      });
    };
    xhr.send(formData);
  });
}

/** True for private (authenticated) Cloudinary assets, which need a signed link to view. */
export function isAuthenticatedCloudinaryUrl(url) {
  if (typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname === "res.cloudinary.com"
      && parsed.pathname.split("/").includes("authenticated");
  } catch {
    return false;
  }
}

export function cloudinaryImageUrl(url, transformation) {
  if (!url || !transformation) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.hostname !== "res.cloudinary.com") return url;
    const segments = parsed.pathname.split("/");
    const uploadIndex = segments.lastIndexOf("upload");
    if (uploadIndex < 0) return url;
    segments.splice(uploadIndex + 1, 0, transformation);
    parsed.pathname = segments.join("/");
    return parsed.toString();
  } catch {
    return url;
  }
}

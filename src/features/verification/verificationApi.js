import { supabase } from "@/lib/supabaseClient";

import {
  parseRejectionReason,
  parseVerificationRequest,
  scaledSize,
} from "@/features/verification/verificationRules";

export {
  MAX_PHOTO_SIDE,
  REJECTION_REASONS,
  isRateLimitError,
  parseRejectionReason,
  parseVerificationRequest,
  rejectionReasonKeys,
  scaledSize,
} from "@/features/verification/verificationRules";

const PHOTO_QUALITY = 0.7;
const DRAFT_KEY = "musaddiqeen-verification-draft-v1";

export async function createVerificationRequest() {
  const { data, error } = await supabase.rpc("create_verification_request");
  if (error) throw error;
  const request = parseVerificationRequest(data);
  if (!request) throw new Error("Invalid verification request response");
  return request;
}

export async function fetchRejectionReason() {
  const { data, error } = await supabase.rpc("get_my_latest_verification_rejection");
  if (error) throw error;
  return parseRejectionReason(data);
}

export function verificationPhotoPath(userId, requestId) {
  return `${userId}/${requestId}.jpg`;
}

export async function uploadVerificationPhoto(userId, requestId, blob) {
  const { error } = await supabase.storage
    .from("verification")
    .upload(verificationPhotoPath(userId, requestId), blob, {
      contentType: "image/jpeg",
      upsert: false,
    });
  // A retry after a dropped response finds the photo already there.
  if (error && !/already exists|duplicate/i.test(String(error.message || ""))) throw error;
}

export async function submitVerification(requestId) {
  const { error } = await supabase.rpc("submit_verification", {
    p_request_id: requestId,
  });
  if (error) throw error;
}

export async function preparePhoto(file) {
  if (!file || !file.type.startsWith("image/")) throw new Error("unsupported_photo");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    if (bitmap.width < 1 || bitmap.height < 1) throw new Error("empty_photo");
    const { width, height } = scaledSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas_unavailable");
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", PHOTO_QUALITY);
    });
    if (!blob) throw new Error("encode_failed");
    return blob;
  } finally {
    bitmap.close?.();
  }
}

/* The draft survives the app being reloaded while the camera is open, so a
   second code does not count against the daily request limit. */
export function readDraft(userId) {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
    return draft?.userId === userId ? parseVerificationRequest(draft) : null;
  } catch {
    return null;
  }
}

export function writeDraft(userId, request) {
  try {
    if (request) localStorage.setItem(DRAFT_KEY, JSON.stringify({ userId, ...request }));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Without storage the member only loses the saved code.
  }
}

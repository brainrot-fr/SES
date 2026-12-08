export const MAX_PHOTO_SIDE = 1280;

export const REJECTION_REASONS = [
  "photo_unclear",
  "paper_text_wrong",
  "gender_mismatch",
  "other",
];

export const rejectionReasonKeys = {
  photo_unclear: "verificationReasonPhotoUnclear",
  paper_text_wrong: "verificationReasonPaperTextWrong",
  gender_mismatch: "verificationReasonGenderMismatch",
  other: "verificationReasonOther",
};

export function parseVerificationRequest(value) {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const { id, code } = row;
  return typeof id === "string" && typeof code === "string" ? { id, code } : null;
}

export function parseRejectionReason(value) {
  return REJECTION_REASONS.includes(value) ? value : "other";
}

export function isRateLimitError(error) {
  return /verification request limit reached/i.test(String(error?.message || ""));
}

/** Fits the photo inside MAX_PHOTO_SIDE and re-encodes it as JPEG, which also drops EXIF data. */
export function scaledSize(width, height, maxSide = MAX_PHOTO_SIDE) {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

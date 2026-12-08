import { supabase } from "@/lib/supabaseClient";
import { REJECTION_REASONS } from "@/features/verification/verificationApi";

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function invokeAdmin(body) {
  const { data, error } = await supabase.functions.invoke("verification-admin", { body });
  if (error) throw error;
  return data;
}

/** The server only returns requests from members of the admin's own gender. */
export async function fetchNextVerification() {
  const data = await invokeAdmin({ action: "queue" });
  if (!isRecord(data) || !Array.isArray(data.requests)) {
    throw new Error("Invalid verification queue response");
  }
  if (data.requests.length === 0) return null;

  const row = data.requests[0];
  if (!isRecord(row)) throw new Error("Invalid verification request");
  const { id, display_name: displayName, code, photo_url: photoUrl } = row;
  if (
    typeof id !== "string"
    || (displayName !== null && typeof displayName !== "string")
    || typeof code !== "string"
    || typeof photoUrl !== "string"
  ) {
    throw new Error("Invalid verification request");
  }
  return { id, displayName, code, photoUrl };
}

export async function decideVerification(requestId, decision, reason) {
  if (decision !== "approved" && decision !== "rejected") {
    throw new Error("Invalid verification decision");
  }
  if (decision === "rejected" && !REJECTION_REASONS.includes(reason)) {
    throw new Error("A rejection reason is required");
  }
  const data = await invokeAdmin({
    action: "decide",
    requestId,
    decision,
    ...(decision === "rejected" ? { reason } : {}),
  });
  if (!isRecord(data) || data.reviewed !== true) {
    throw new Error("Verification decision was not confirmed");
  }
}

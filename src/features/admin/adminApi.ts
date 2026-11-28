import { supabase } from "../../lib/supabase";
import type { TranslationKey } from "../../providers/LanguageProvider";

export type VerificationRequest = {
  id: string;
  displayName: string | null;
  code: string;
  photoUrl: string;
};

export type ReportReason = "spam" | "harassment" | "inappropriate";

export type ReportGroup = {
  postId: string;
  reportCount: number;
  reasons: ReportReason[];
  body: string;
  mediaUrl: string | null;
};

export type ReportAction = "dismiss" | "remove_post" | "ban_author";
export type VerificationDecision = "approved" | "rejected";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isReportReason(value: unknown): value is ReportReason {
  return value === "spam" || value === "harassment" || value === "inappropriate";
}

async function invokeAdmin(body: JsonRecord): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke("verification-admin", {
    body,
  });
  if (error) throw error;
  return data;
}

export async function fetchNextVerification(): Promise<VerificationRequest | null> {
  const data = await invokeAdmin({ action: "queue" });
  if (!isRecord(data) || !Array.isArray(data.requests)) {
    throw new Error("Invalid verification queue response");
  }
  if (data.requests.length === 0) return null;

  const row: unknown = data.requests[0];
  if (!isRecord(row)) throw new Error("Invalid verification request");
  const { id, display_name, code, photo_url } = row;
  if (
    typeof id !== "string" ||
    (display_name !== null && typeof display_name !== "string") ||
    typeof code !== "string" ||
    typeof photo_url !== "string"
  ) {
    throw new Error("Invalid verification request");
  }

  return { id, displayName: display_name, code, photoUrl: photo_url };
}

export async function decideVerification(
  requestId: string,
  decision: VerificationDecision,
  reason?: string,
): Promise<void> {
  const data = await invokeAdmin({
    action: "decide",
    requestId,
    decision,
    ...(reason ? { reason } : {}),
  });
  if (!isRecord(data) || data.reviewed !== true) {
    throw new Error("Verification decision was not confirmed");
  }
}

export async function fetchReports(): Promise<ReportGroup[]> {
  const data = await invokeAdmin({ action: "reports" });
  if (!isRecord(data) || !Array.isArray(data.reports)) {
    throw new Error("Invalid reports response");
  }

  return data.reports.map((value: unknown) => {
    if (!isRecord(value)) throw new Error("Invalid report group");
    const { post_id, report_count, reasons, body, media_url } = value;
    if (
      typeof post_id !== "string" ||
      typeof report_count !== "number" ||
      !Number.isInteger(report_count) ||
      report_count < 1 ||
      !Array.isArray(reasons) ||
      !reasons.every(isReportReason) ||
      typeof body !== "string" ||
      (media_url !== null && typeof media_url !== "string")
    ) {
      throw new Error("Invalid report group");
    }

    return {
      postId: post_id,
      reportCount: report_count,
      reasons,
      body,
      mediaUrl: media_url,
    };
  });
}

export async function resolveReport(
  postId: string,
  action: ReportAction,
  reason: string,
): Promise<void> {
  const data = await invokeAdmin({
    action: "resolve_report",
    postId,
    resolution: action,
    reason,
  });
  if (!isRecord(data) || data.resolved !== true) {
    throw new Error("Report action was not confirmed");
  }
}

export function adminErrorMessage(
  error: unknown,
  t: (key: TranslationKey) => string,
  fallbackKey: TranslationKey,
): string {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String(error.message || "")
      : "";
  const navigatorIsOffline =
    typeof navigator !== "undefined" &&
    "onLine" in navigator &&
    navigator.onLine === false;
  if (
    navigatorIsOffline ||
    /failed to fetch|failed to send a request|networkerror|load failed|network request failed|offline/i.test(message)
  ) {
    return t("errorOffline");
  }
  return t(fallbackKey);
}

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  destroyCloudinaryAsset,
  getCloudinaryAssetFromUrl,
} from "../delete-account/cloudinary.js";
import {
  groupReportsByPost,
  isAllowedVerificationReason,
  profileGenderForAdmin,
} from "./helpers.js";
import type { Database } from "../_shared/database.types.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;
type ServiceClient = SupabaseClient<Database>;
type ProfileGender = "female" | "male";
type PostMedia = {
  id: string;
  author_id: string;
  body: string;
  media_url: string | null;
  media_type: string | null;
  media_public_id: string | null;
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function getQueue(supabase: ServiceClient, adminId: string, claimedGender: string) {
  const { data: requests, error } = await supabase
    .from("verification_requests")
    .select("id, user_id, code, created_at, photo_path")
    .eq("status", "pending")
    .eq("claimed_gender", claimedGender)
    .neq("user_id", adminId)
    .order("created_at", { ascending: true })
    .limit(20);

  if (error) return jsonResponse({ error: "Could not load verification queue" }, 500);
  if (!requests?.length) return jsonResponse({ requests: [] });
  if (requests.some((request) => !request.photo_path)) {
    return jsonResponse({ error: "A verification photo is unavailable" }, 500);
  }

  const userIds = [...new Set(requests.map((request) => request.user_id))];
  const { data: profiles, error: profilesError } = await supabase
    .from("social_profiles")
    .select("user_id, display_name")
    .in("user_id", userIds);
  if (profilesError) return jsonResponse({ error: "Could not load verification queue" }, 500);

  const displayNames = new Map((profiles ?? []).map((profile) => [profile.user_id, profile.display_name]));
  const queuedRequests = await Promise.all(requests.map(async (request) => {
    if (!request.photo_path) return null;
    const { data, error: signedUrlError } = await supabase.storage
      .from("verification")
      .createSignedUrl(request.photo_path, 120);
    if (signedUrlError || !data?.signedUrl) return null;

    return {
      id: request.id,
      display_name: displayNames.get(request.user_id) ?? null,
      code: request.code,
      created_at: request.created_at,
      photo_url: data.signedUrl,
    };
  }));
  if (queuedRequests.some((request) => !request)) {
    return jsonResponse({ error: "Could not load verification photos" }, 500);
  }

  return jsonResponse({ requests: queuedRequests });
}

async function decideVerification(
  supabase: ServiceClient,
  adminId: string,
  body: JsonRecord,
) {
  const { requestId, decision, reason } = body;
  if (!isUuid(requestId)) return jsonResponse({ error: "Invalid requestId" }, 400);
  if (decision !== "approved" && decision !== "rejected") {
    return jsonResponse({ error: "Invalid decision" }, 400);
  }
  if (reason !== undefined && reason !== null && !isAllowedVerificationReason(reason)) {
    return jsonResponse({ error: "Invalid reason" }, 400);
  }
  if (decision === "rejected" && !isAllowedVerificationReason(reason)) {
    return jsonResponse({ error: "A valid rejection reason is required" }, 400);
  }

  const { data: verificationRequest, error: requestError } = await supabase
    .from("verification_requests")
    .select("photo_path")
    .eq("id", requestId)
    .eq("status", "pending")
    .maybeSingle();
  if (requestError) return jsonResponse({ error: "Could not load verification request" }, 500);
  if (!verificationRequest) return jsonResponse({ error: "Verification request not found" }, 404);

  const { error: reviewError } = await supabase.rpc("review_verification", {
    p_request_id: requestId,
    p_admin_id: adminId,
    p_decision: decision,
    p_reason: typeof reason === "string" ? reason : null,
  });
  if (reviewError) return jsonResponse({ error: "Could not review verification request" }, 400);

  if (verificationRequest.photo_path) {
    const { error: removeError } = await supabase.storage
      .from("verification")
      .remove([verificationRequest.photo_path]);
    if (removeError) return jsonResponse({ error: "Could not delete verification photo" }, 502);
  }

  const { error: updateError } = await supabase
    .from("verification_requests")
    .update({ photo_deleted_at: new Date().toISOString() })
    .eq("id", requestId);
  if (updateError) return jsonResponse({ error: "Could not record photo deletion" }, 500);

  return jsonResponse({ reviewed: true });
}

async function getReports(supabase: ServiceClient, adminGender: ProfileGender) {
  const reports: Array<{ post_id: string; reason: string }> = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("post_reports")
      .select("post_id, reason")
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) return jsonResponse({ error: "Could not load reports" }, 500);
    reports.push(...(data ?? []));
    if ((data?.length ?? 0) < pageSize) break;
  }

  const postIds = [...new Set(reports.map((report) => report.post_id))];
  const posts: PostMedia[] = [];
  for (let offset = 0; offset < postIds.length; offset += 100) {
    const ids = postIds.slice(offset, offset + 100);
    const { data, error } = await supabase
      .from("posts")
      .select("id, author_id, body, media_url, media_type, media_public_id")
      .in("id", ids);
    if (error) return jsonResponse({ error: "Could not load reported posts" }, 500);
    posts.push(...(data ?? []));
  }

  const authorIds = [...new Set(posts.map((post) => post.author_id))];
  const matchingAuthorIds = new Set<string>();
  for (let offset = 0; offset < authorIds.length; offset += 100) {
    const ids = authorIds.slice(offset, offset + 100);
    const { data, error } = await supabase
      .from("profiles")
      .select("id")
      .eq("onboarding_gender", adminGender)
      .in("id", ids);
    if (error) return jsonResponse({ error: "Could not load reported post authors" }, 500);
    for (const profile of data ?? []) matchingAuthorIds.add(profile.id);
  }

  return jsonResponse({
    reports: groupReportsByPost(
      reports,
      posts.filter((post) => matchingAuthorIds.has(post.author_id)),
    ),
  });
}

async function logModerationAction(
  supabase: ServiceClient,
  adminId: string,
  post: PostMedia,
  action: string,
  reason: string,
) {
  const { error } = await supabase.from("moderation_actions").insert({
    admin_id: adminId,
    action,
    target_user_id: post.author_id,
    target_post_id: post.id,
    reason,
  });
  if (error) return jsonResponse({ error: "Could not record moderation action" }, 500);
  return null;
}

async function resolveReport(
  supabase: ServiceClient,
  adminId: string,
  adminGender: ProfileGender,
  body: JsonRecord,
) {
  const { postId, reason } = body;
  const action = body.resolution;
  if (!isUuid(postId)) return jsonResponse({ error: "Invalid postId" }, 400);
  if (!["dismiss", "remove_post", "ban_author"].includes(String(action))) {
    return jsonResponse({ error: "Invalid action" }, 400);
  }
  if (typeof reason !== "string" || !reason.trim() || reason.length > 500) {
    return jsonResponse({ error: "A valid reason is required" }, 400);
  }

  const { data: post, error: postError } = await supabase
    .from("posts")
    .select("id, author_id, body, media_url, media_type, media_public_id")
    .eq("id", postId)
    .maybeSingle();
  if (postError) return jsonResponse({ error: "Could not load reported post" }, 500);
  if (!post) return jsonResponse({ error: "Reported post not found" }, 404);

  const { data: author, error: authorError } = await supabase
    .from("profiles")
    .select("onboarding_gender")
    .eq("id", post.author_id)
    .maybeSingle();
  if (authorError) return jsonResponse({ error: "Could not load reported post author" }, 500);
  if (!author || author.onboarding_gender !== adminGender) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  const { data: report, error: reportError } = await supabase
    .from("post_reports")
    .select("id")
    .eq("post_id", post.id)
    .limit(1)
    .maybeSingle();
  if (reportError) return jsonResponse({ error: "Could not load reports" }, 500);
  if (!report) return jsonResponse({ error: "Post has no active reports" }, 404);

  if (action === "dismiss") {
    const { error } = await supabase.from("post_reports").delete().eq("post_id", post.id);
    if (error) return jsonResponse({ error: "Could not dismiss reports" }, 500);

    const logError = await logModerationAction(
      supabase,
      adminId,
      post,
      "report_dismissed",
      reason,
    );
    if (logError) return logError;
    return jsonResponse({ resolved: true });
  }

  if (action === "remove_post") {
    const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
    const asset = post.media_public_id && post.media_type
      ? { publicId: post.media_public_id, resourceType: post.media_type }
      : getCloudinaryAssetFromUrl(post.media_url, cloudName);

    if (asset) {
      const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
      const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
      if (!cloudName || !apiKey || !apiSecret) {
        return jsonResponse({ error: "Post media deletion is not configured" }, 500);
      }
      if (!["image", "video", "raw"].includes(asset.resourceType)) {
        return jsonResponse({ error: "Unsupported post media type" }, 400);
      }

      try {
        await destroyCloudinaryAsset(asset, { cloudName, apiKey, apiSecret });
      } catch {
        return jsonResponse({ error: "Could not delete post media" }, 502);
      }
    }

    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) return jsonResponse({ error: "Could not remove post" }, 500);

    const logError = await logModerationAction(
      supabase,
      adminId,
      post,
      "post_removed",
      reason,
    );
    if (logError) return logError;
    return jsonResponse({ resolved: true });
  }

  const { error: banError } = await supabase.rpc("ban_user", {
    p_admin_id: adminId,
    p_target_id: post.author_id,
    p_reason: reason,
  });
  if (banError) return jsonResponse({ error: "Could not ban post author" }, 400);

  const { error: authBanError } = await supabase.auth.admin.updateUserById(post.author_id, {
    ban_duration: "876000h",
  });
  if (authBanError) return jsonResponse({ error: "Could not ban post author account" }, 500);

  return jsonResponse({ resolved: true });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return jsonResponse({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Verification admin is not configured" }, 500);
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);
  if (userError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

  const { data: admin, error: adminError } = await supabase
    .from("admins")
    .select("gender")
    .eq("user_id", user.id)
    .maybeSingle();
  if (adminError) return jsonResponse({ error: "Could not authorize administrator" }, 500);
  const profileGender: ProfileGender | null = profileGenderForAdmin(admin?.gender);
  if (!admin || !profileGender) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  if (!isRecord(body) || typeof body.action !== "string") {
    return jsonResponse({ error: "An action is required" }, 400);
  }

  try {
    switch (body.action) {
      case "queue":
        return await getQueue(supabase, user.id, profileGender);
      case "decide":
        return await decideVerification(supabase, user.id, body);
      case "reports":
        return await getReports(supabase, profileGender);
      case "resolve_report":
        return await resolveReport(supabase, user.id, profileGender, body);
      default:
        return jsonResponse({ error: "Unknown action" }, 400);
    }
  } catch {
    console.error("[verification-admin] action failed");
    return jsonResponse({ error: "Could not complete moderation action" }, 500);
  }
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { v2 as cloudinary } from "npm:cloudinary@2";
import {
  getCloudinaryUploadFolder,
  getCloudinaryUploadPreset,
} from "../_shared/cloudinary-helpers.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;

function jsonResponse(body: JsonRecord, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return jsonResponse({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
  if (!supabaseUrl || !serviceRoleKey || !cloudName || !apiKey || !apiSecret) {
    return jsonResponse({
      error: "Cloudinary upload signing is not configured",
    }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser(
    token,
  );
  if (userError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }
  if (
    !isRecord(body) ||
    (body.resourceType !== "image" && body.resourceType !== "video")
  ) {
    return jsonResponse({ error: "Invalid resourceType" }, 400);
  }
  const resourceType = body.resourceType;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("verification_status, onboarding_gender")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return jsonResponse({ error: "Could not load profile" }, 500);
  }
  if (!profile || profile.verification_status !== "approved") {
    return jsonResponse({ error: "Approved membership is required" }, 403);
  }
  if (
    profile.onboarding_gender !== "female" &&
    profile.onboarding_gender !== "male"
  ) {
    return jsonResponse(
      { error: "A valid membership gender is required" },
      403,
    );
  }

  const folder = getCloudinaryUploadFolder(profile.onboarding_gender, user.id);
  const uploadPreset = getCloudinaryUploadPreset(
    resourceType,
    profile.onboarding_gender,
  );

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("media_upload_log")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", hourAgo);
  if (countError) {
    return jsonResponse({ error: "Could not check upload limit" }, 500);
  }
  if ((count ?? 0) >= 20) {
    return jsonResponse({ error: "Upload signature limit reached" }, 429);
  }

  const { error: logError } = await supabase
    .from("media_upload_log")
    .insert({ user_id: user.id, resource_type: resourceType });
  if (logError) {
    return jsonResponse({ error: "Could not record upload signature" }, 500);
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = {
    timestamp,
    upload_preset: uploadPreset,
    folder,
    type: "authenticated",
  };
  const signature = cloudinary.utils.api_sign_request(params, apiSecret);

  return jsonResponse({
    cloudName,
    apiKey,
    timestamp,
    signature,
    uploadPreset,
    folder,
    type: "authenticated",
    resourceType,
  });
});

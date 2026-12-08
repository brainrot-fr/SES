import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { destroyCloudinaryAsset } from "../delete-account/cloudinary.js";
import { isCloudinaryPublicIdInUserFolder } from "../_shared/cloudinary-helpers.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;
type ProfileGender = "female" | "male";
type DeletionTarget =
  | { kind: "post"; postId: string }
  | { kind: "publicId"; publicId: string; resourceType: "image" | "video" };

function jsonResponse(body: JsonRecord, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      .test(value);
}

function getDeletionTarget(body: unknown): DeletionTarget | null {
  if (!isRecord(body)) return null;

  if (
    isUuid(body.postId) &&
    body.publicId === undefined &&
    body.resourceType === undefined
  ) {
    return { kind: "post", postId: body.postId };
  }
  if (
    body.postId === undefined &&
    typeof body.publicId === "string" &&
    (body.resourceType === "image" || body.resourceType === "video")
  ) {
    return {
      kind: "publicId",
      publicId: body.publicId,
      resourceType: body.resourceType,
    };
  }
  return null;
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
      error: "Cloudinary media deletion is not configured",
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
  const target = getDeletionTarget(body);
  if (!target) {
    return jsonResponse({
      error: "Provide postId or publicId and resourceType",
    }, 400);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("onboarding_gender")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return jsonResponse({ error: "Could not load profile" }, 500);
  }
  if (
    !profile ||
    (profile.onboarding_gender !== "female" &&
      profile.onboarding_gender !== "male")
  ) {
    return jsonResponse(
      { error: "A valid membership gender is required" },
      403,
    );
  }
  const gender: ProfileGender = profile.onboarding_gender;

  let publicId: string;
  let resourceType: "image" | "video";
  if (target.kind === "post") {
    const { data: post, error: postError } = await supabase
      .from("posts")
      .select("media_public_id, media_type")
      .eq("id", target.postId)
      .eq("author_id", user.id)
      .maybeSingle();
    if (postError) {
      return jsonResponse({ error: "Could not load post media" }, 500);
    }
    if (!post) return jsonResponse({ error: "Post not found" }, 404);
    if (
      typeof post.media_public_id !== "string" ||
      (post.media_type !== "image" && post.media_type !== "video")
    ) {
      return jsonResponse({ error: "Post media not found" }, 404);
    }
    publicId = post.media_public_id;
    resourceType = post.media_type;
  } else {
    publicId = target.publicId;
    resourceType = target.resourceType;
  }

  if (!isCloudinaryPublicIdInUserFolder(publicId, gender, user.id)) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  try {
    await destroyCloudinaryAsset(
      { publicId, resourceType },
      { cloudName, apiKey, apiSecret },
    );
  } catch {
    return jsonResponse({ error: "Could not delete post media" }, 502);
  }

  if (target.kind === "post") {
    const { error: updateError } = await supabase
      .from("posts")
      .update({
        media_public_id: null,
        media_url: null,
        media_type: null,
        media_format: null,
        media_width: null,
        media_height: null,
        media_bytes: null,
        media_alt: null,
      })
      .eq("id", target.postId)
      .eq("author_id", user.id);
    if (updateError) {
      return jsonResponse({ error: "Could not clear post media" }, 500);
    }
  }

  return jsonResponse({ deleted: true });
});

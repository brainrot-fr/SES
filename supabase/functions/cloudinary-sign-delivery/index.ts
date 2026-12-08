import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { v2 as cloudinary } from "npm:cloudinary@2";
import {
  getDeliveryVariant,
  isSafeCloudinaryValue,
  parseCloudinaryAssetUrl,
  parseDeliveryItems,
} from "../_shared/cloudinary-delivery.js";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;
type DeliveryItem =
  | { kind: "post"; id: string; variant: string }
  | { kind: "avatar"; userId: string; variant: string };

function jsonResponse(body: JsonRecord, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME");
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY");
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET");
  if (!supabaseUrl || !anonKey || !cloudName || !apiKey || !apiSecret) {
    return jsonResponse({
      error: "Cloudinary delivery signing is not configured",
    }, 500);
  }

  let items: DeliveryItem[];
  try {
    items = parseDeliveryItems(await request.json());
  } catch (error) {
    if (error instanceof SyntaxError) {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
    if (error instanceof RangeError) {
      return jsonResponse({ error: "A maximum of 30 items is allowed" }, 400);
    }
    return jsonResponse({ error: "Invalid delivery items" }, 400);
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser(
    token,
  );
  if (userError || !user) return jsonResponse({ error: "Unauthorized" }, 401);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("verification_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return jsonResponse({ error: "Could not load membership" }, 500);
  }
  if (!profile || profile.verification_status !== "approved") {
    return jsonResponse({ error: "Approved membership is required" }, 403);
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
  });
  const urls: Record<string, string> = {};

  for (const item of items) {
    const variant = getDeliveryVariant(item.variant);
    let publicId: string | null = null;
    let format: string | null = null;
    let version: number | undefined;

    if (item.kind === "post") {
      const { data: post, error: postError } = await supabase
        .from("posts")
        .select("media_public_id, media_type, media_format, media_url")
        .eq("id", item.id)
        .maybeSingle();
      if (postError) {
        return jsonResponse({ error: "Could not load post media" }, 500);
      }
      if (
        !post ||
        typeof post.media_public_id !== "string" ||
        (post.media_type !== "image" && post.media_type !== "video") ||
        !isSafeCloudinaryValue(post.media_format) ||
        post.media_type !== variant.resourceType
      ) continue;

      publicId = post.media_public_id;
      format = post.media_format;
      const source = parseCloudinaryAssetUrl(post.media_url, cloudName);
      if (
        source?.publicId === publicId &&
        source.resourceType === post.media_type
      ) {
        version = source.version;
      }
    } else {
      const { data: canView, error: accessError } = await supabase.rpc(
        "can_view_post_by_gender",
        { p_author_id: item.userId },
      );
      if (accessError) {
        return jsonResponse({ error: "Could not verify avatar access" }, 500);
      }
      if (!canView) continue;

      const { data: socialProfile, error: avatarError } = await supabase
        .from("social_profiles")
        .select("avatar_url")
        .eq("user_id", item.userId)
        .maybeSingle();
      if (avatarError) {
        return jsonResponse({ error: "Could not load avatar" }, 500);
      }

      const avatar = parseCloudinaryAssetUrl(
        socialProfile?.avatar_url,
        cloudName,
      );
      if (!avatar || avatar.resourceType !== "image") continue;
      publicId = avatar.publicId;
      format = avatar.format;
      version = avatar.version;
    }

    if (!publicId || !format) continue;
    const url = cloudinary.url(publicId, {
      type: "authenticated",
      sign_url: true,
      secure: true,
      resource_type: variant.resourceType,
      format: item.variant === "video_poster" ? "jpg" : format,
      ...(variant.transformation
        ? { transformation: variant.transformation }
        : {}),
      ...(version !== undefined ? { version } : {}),
    });
    const key = item.kind === "post"
      ? `post:${item.id}:${item.variant}`
      : `avatar:${item.userId}:${item.variant}`;
    urls[key] = url;
  }

  return jsonResponse({ urls });
});

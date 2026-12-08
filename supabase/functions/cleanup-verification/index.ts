import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import type { Database } from "../_shared/database.types.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

function authorized(request: Request) {
  const expected = Deno.env.get("CRON_SECRET") ?? "";
  const provided = request.headers.get("x-cron-secret") ?? "";
  if (!expected || expected.length !== provided.length) return false;

  let difference = 0;
  for (let index = 0; index < expected.length; index++) {
    difference |= expected.charCodeAt(index) ^ provided.charCodeAt(index);
  }
  return difference === 0;
}

async function loadOldRequests(
  supabase: SupabaseClient<Database>,
  status: "draft" | "pending",
  cutoff: string,
) {
  const requests: Array<{ id: string; user_id: string; photo_path: string | null }> = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("verification_requests")
      .select("id, user_id, photo_path")
      .eq("status", status)
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error("Could not load expired verification requests");
    requests.push(...(data ?? []));
    if ((data?.length ?? 0) < pageSize) return requests;
  }
}

async function removePhotos(
  supabase: SupabaseClient<Database>,
  paths: string[],
) {
  for (let offset = 0; offset < paths.length; offset += 100) {
    const { error } = await supabase.storage
      .from("verification")
      .remove(paths.slice(offset, offset + 100));
    if (error) throw new Error("Could not delete expired verification photos");
  }
}

async function mutateRequestRows(
  supabase: SupabaseClient<Database>,
  requests: Array<{ id: string; user_id: string; photo_path: string | null }>,
  status: "draft" | "pending",
  mutation: "delete" | "expire",
) {
  const requestIdChunks = [];
  for (let offset = 0; offset < requests.length; offset += 100) {
    requestIdChunks.push(requests.slice(offset, offset + 100));
  }

  for (const chunk of requestIdChunks) {
    const ids = chunk.map((request) => request.id);
    const result = mutation === "delete"
      ? await supabase.from("verification_requests").delete().in("id", ids).eq("status", status)
      : await supabase
        .from("verification_requests")
        .update({ status: "expired", photo_deleted_at: new Date().toISOString() })
        .in("id", ids)
        .eq("status", status);
    if (result.error) throw new Error("Could not update expired verification requests");
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!authorized(request)) return json({ error: "Unauthorized" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ error: "Verification cleanup is not configured" }, 500);
  }

  const supabase = createClient<Database>(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const now = Date.now();
  const draftCutoff = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const pendingCutoff = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();

  try {
    const drafts = await loadOldRequests(supabase, "draft", draftCutoff);
    const draftsToRemove = drafts.map((request) =>
      request.photo_path ?? `${request.user_id}/${request.id}.jpg`
    );
    await removePhotos(supabase, draftsToRemove);
    await mutateRequestRows(supabase, drafts, "draft", "delete");

    const pending = await loadOldRequests(supabase, "pending", pendingCutoff);
    await removePhotos(
      supabase,
      pending.flatMap((request) => request.photo_path ? [request.photo_path] : []),
    );

    const userIds = [...new Set(pending.map((request) => request.user_id))];
    for (let offset = 0; offset < userIds.length; offset += 100) {
      const { error } = await supabase
        .from("profiles")
        .update({ verification_status: "rejected" })
        .in("id", userIds.slice(offset, offset + 100))
        .eq("verification_status", "pending");
      if (error) throw new Error("Could not reset expired verification profiles");
    }
    await mutateRequestRows(supabase, pending, "pending", "expire");

    return json({ drafts_deleted: drafts.length, pending_expired: pending.length });
  } catch {
    console.error("[cleanup-verification] cleanup failed");
    return json({ error: "Could not clean up verification requests" }, 500);
  }
});

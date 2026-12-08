/**
 * signedMedia.js
 * Member photos and videos are stored as private (authenticated) Cloudinary
 * assets. To show one, the app asks the cloudinary-sign-delivery edge
 * function for a short-lived signed link. Requests made in the same tick are
 * batched (up to 30 items per call) and links are cached for 30 minutes.
 */

const BATCH_SIZE = 30;
const TTL_MS = 30 * 60 * 1000;

export function signedMediaKey(item) {
  return item.kind === "post"
    ? `post:${item.id}:${item.variant}`
    : `avatar:${item.userId}:${item.variant}`;
}

async function defaultRequestBatch(items) {
  const { supabase } = await import("@/lib/supabaseClient");
  if (!supabase) return {};
  const { data, error } = await supabase.functions.invoke("cloudinary-sign-delivery", {
    body: { items },
  });
  if (error) throw error;
  return data?.urls && typeof data.urls === "object" ? data.urls : {};
}

function cacheKey(item, tag) {
  return `${signedMediaKey(item)}|${tag}`;
}

export function createSignedMediaLoader({
  requestBatch = defaultRequestBatch,
  now = () => Date.now(),
  schedule = (callback) => setTimeout(callback, 0),
} = {}) {
  const cache = new Map();
  const pending = new Map();
  let queue = [];
  let scheduled = false;
  let generation = 0;

  const flush = async () => {
    scheduled = false;
    const items = queue;
    queue = [];
    const flushGeneration = generation;
    for (let offset = 0; offset < items.length; offset += BATCH_SIZE) {
      const batch = items.slice(offset, offset + BATCH_SIZE);
      let urls = {};
      try {
        urls = await requestBatch(batch.map((entry) => entry.item));
      } catch (error) {
        console.error("[media] could not sign media links", error);
      }
      for (const { item, cacheKey: key } of batch) {
        const responseKey = signedMediaKey(item);
        const url = typeof urls?.[responseKey] === "string" ? urls[responseKey] : null;
        if (url && flushGeneration === generation) cache.set(key, { url, expiresAt: now() + TTL_MS });
        const waiters = pending.get(key) || [];
        pending.delete(key);
        waiters.forEach((resolve) => resolve(url));
      }
    }
  };

  return {
    /** `tag` (such as the stored URL) keeps a changed avatar from reusing an old link. */
    getCached(item, tag = "") {
      const key = cacheKey(item, tag);
      const cached = cache.get(key);
      if (!cached) return null;
      if (cached.expiresAt <= now()) {
        cache.delete(key);
        return null;
      }
      return cached.url;
    },
    load(item, tag = "") {
      const cachedUrl = this.getCached(item, tag);
      if (cachedUrl) return Promise.resolve(cachedUrl);
      const key = cacheKey(item, tag);
      return new Promise((resolve) => {
        if (pending.has(key)) {
          pending.get(key).push(resolve);
          return;
        }
        pending.set(key, [resolve]);
        queue.push({ item, cacheKey: key });
        if (!scheduled) {
          scheduled = true;
          schedule(flush);
        }
      });
    },
    clear() {
      generation += 1;
      cache.clear();
    },
  };
}

export const signedMediaLoader = createSignedMediaLoader();

import { useEffect, useState } from "react";
import { cloudinaryImageUrl, isAuthenticatedCloudinaryUrl } from "@/lib/cloudinaryUpload";
import { signedMediaKey, signedMediaLoader } from "@/lib/signedMedia";

/**
 * Returns a URL the browser can load for a stored media file.
 * - Private (authenticated) Cloudinary files get a signed link for `item`.
 * - Older public Cloudinary files keep using `fallbackTransformation`.
 * - Anything else (external avatars, no URL) is returned as is.
 *
 * @param {string | null | undefined} url the stored media URL
 * @param {{ kind: "post", id: string, variant: string } | { kind: "avatar", userId: string, variant: "avatar" } | null} item
 * @param {string} [fallbackTransformation]
 */
export function useMediaUrl(url, item, fallbackTransformation) {
  const needsSigning = Boolean(item) && isAuthenticatedCloudinaryUrl(url);
  const key = needsSigning ? `${signedMediaKey(item)}|${url}` : null;
  const [signed, setSigned] = useState(() => ({
    key,
    url: needsSigning ? signedMediaLoader.getCached(item, url) : null,
  }));

  useEffect(() => {
    if (!needsSigning) return undefined;
    let active = true;
    const cachedUrl = signedMediaLoader.getCached(item, url);
    if (cachedUrl) {
      setSigned({ key, url: cachedUrl });
      return undefined;
    }
    signedMediaLoader.load(item, url).then((signedUrl) => {
      if (active) setSigned({ key, url: signedUrl });
    });
    return () => {
      active = false;
    };
    // The key captures every field of item that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, needsSigning]);

  if (!url) return "";
  if (needsSigning) return signed.key === key ? signed.url || "" : "";
  return fallbackTransformation ? cloudinaryImageUrl(url, fallbackTransformation) : url;
}

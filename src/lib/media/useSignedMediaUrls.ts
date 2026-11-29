import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError } from "../friendlyError";
import { useLang } from "../../providers/LanguageProvider";
import { supabase } from "../supabase";
import {
  fetchSignedMediaUrls,
  signedMediaKey,
} from "./mediaClient";
import type { SignedMediaItem, SignedMediaUrls } from "./types";

type SignedMediaUrlState = {
  urls: SignedMediaUrls;
  loading: boolean;
  error: string | null;
};

export function useSignedMediaUrls(items: SignedMediaItem[]) {
  const { t } = useLang();
  const [state, setState] = useState<SignedMediaUrlState>({
    urls: {},
    loading: items.length > 0,
    error: null,
  });
  const retriedKeys = useRef(new Set<string>());
  const authUserId = useRef<string | null | undefined>(undefined);
  const [authRevision, setAuthRevision] = useState(0);
  const serializedItems = JSON.stringify(items);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const nextUserId = session?.user?.id ?? null;
        if (authUserId.current !== nextUserId) {
          authUserId.current = nextUserId;
          retriedKeys.current.clear();
          setState({ urls: {}, loading: true, error: null });
          setAuthRevision((revision) => revision + 1);
        }
      },
    );
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    const requestedItems = JSON.parse(serializedItems) as SignedMediaItem[];
    if (requestedItems.length === 0) {
      setState({ urls: {}, loading: false, error: null });
      return () => {
        active = false;
      };
    }
    setState((current) => ({ ...current, loading: true, error: null }));
    fetchSignedMediaUrls(requestedItems)
      .then((urls) => {
        if (active) setState({ urls, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (active) {
          setState((current) => ({
            ...current,
            loading: false,
            error: friendlyError(error, t, "mediaDeliveryFailed"),
          }));
        }
      });
    return () => {
      active = false;
    };
  }, [authRevision, serializedItems, t]);

  const retry = useCallback(
    async (item: SignedMediaItem): Promise<void> => {
      const key = signedMediaKey(item);
      if (retriedKeys.current.has(key)) return;
      retriedKeys.current.add(key);
      try {
        const urls = await fetchSignedMediaUrls([item], { force: true });
        setState((current) => {
          const nextUrls = { ...current.urls };
          if (urls[key]) nextUrls[key] = urls[key];
          else delete nextUrls[key];
          return { ...current, urls: nextUrls, error: null };
        });
      } catch (error) {
        setState((current) => ({
          ...current,
          error: friendlyError(error, t, "mediaDeliveryFailed"),
        }));
      }
    },
    [t],
  );

  return { ...state, retry };
}

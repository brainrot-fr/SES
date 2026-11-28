import type en from "../i18n/en";

export type ErrorTranslator = (key: keyof typeof en) => string;

export function friendlyError(
  error: unknown,
  t: ErrorTranslator,
  fallbackKey: keyof typeof en = "errorGeneric",
): string {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? String(error.message || "")
      : "";
  const navigatorIsOffline =
    typeof navigator !== "undefined" &&
    "onLine" in navigator &&
    navigator.onLine === false;
  const networkFailed =
    /failed to fetch|networkerror|load failed|network request failed/i.test(message);

  if (navigatorIsOffline || networkFailed) return t("errorOffline");
  return message || t(fallbackKey);
}

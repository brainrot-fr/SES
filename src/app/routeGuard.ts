import type { AccountProfile } from "../features/profile/accountProfile";

export type RouteGuardInput = {
  languageReady: boolean;
  languageChosen: boolean;
  authReady: boolean;
  userId: string | null;
  profileReady: boolean;
  profile: AccountProfile | null;
  profileError: unknown | null;
  adminGender: string | null;
  adminLoading: boolean;
  adminError: unknown | null;
  group: string;
  screen: string;
};

export type RouteDecision =
  | { kind: "wait" }
  | { kind: "allow" }
  | { kind: "redirect"; href: string; toastKey?: "adminCheckError" };

const LANGUAGE_ROUTE = "/(language)";
const AUTH_ROUTE = "/(auth)/sign-in";
const GENDER_ROUTE = "/(onboarding)/gender";
const FOLLOWER_ROUTE = "/(onboarding)/confirmation";
const COUNTRY_ROUTE = "/(onboarding)/country";
const PROFILE_ERROR_ROUTE = "/(onboarding)/profile-error";
const VERIFICATION_ROUTE = "/(verification)";
const WAITING_ROUTE = "/(verification)/waiting";
const BANNED_ROUTE = "/(verification)/banned";
const APP_ROUTE = "/(app)/(tabs)";

export function decideRoute(input: RouteGuardInput): RouteDecision {
  const { group, screen } = input;

  if (!input.languageReady || !input.authReady) return { kind: "wait" };
  if (!input.languageChosen) {
    return group === "(language)"
      ? { kind: "allow" }
      : { kind: "redirect", href: LANGUAGE_ROUTE };
  }
  if (!input.userId) {
    return group === "(auth)"
      ? { kind: "allow" }
      : { kind: "redirect", href: AUTH_ROUTE };
  }
  if (!input.profileReady) return { kind: "wait" };
  if (input.profileError && !input.profile) {
    return group === "(onboarding)" && screen === "profile-error"
      ? { kind: "allow" }
      : { kind: "redirect", href: PROFILE_ERROR_ROUTE };
  }

  const profile = input.profile;
  if (!profile?.onboarding_gender) {
    return group === "(onboarding)" && screen === "gender"
      ? { kind: "allow" }
      : { kind: "redirect", href: GENDER_ROUTE };
  }
  if (!profile.follower_confirmed) {
    return group === "(onboarding)" && screen === "confirmation"
      ? { kind: "allow" }
      : { kind: "redirect", href: FOLLOWER_ROUTE };
  }
  if (!profile.onboarding_completed_at) {
    return group === "(onboarding)" && screen === "country"
      ? { kind: "allow" }
      : { kind: "redirect", href: COUNTRY_ROUTE };
  }
  if (
    profile.verification_status === "rejected" &&
    group === "(onboarding)" &&
    screen === "gender"
  ) {
    return { kind: "allow" };
  }

  switch (profile.verification_status) {
    case "pending":
      return group === "(verification)" && screen === "waiting"
        ? { kind: "allow" }
        : { kind: "redirect", href: WAITING_ROUTE };
    case "banned":
      return group === "(verification)" && screen === "banned"
        ? { kind: "allow" }
        : { kind: "redirect", href: BANNED_ROUTE };
    case "approved":
      if (group === "(admin)") {
        if (input.adminLoading) return { kind: "wait" };
        if (input.adminError) {
          return {
            kind: "redirect",
            href: APP_ROUTE,
            toastKey: "adminCheckError",
          };
        }
        return input.adminGender === "female" || input.adminGender === "male"
          ? { kind: "allow" }
          : { kind: "redirect", href: APP_ROUTE };
      }
      return group === "(app)"
        ? { kind: "allow" }
        : { kind: "redirect", href: APP_ROUTE };
    case "unsubmitted":
    case "rejected":
    default:
      return group === "(verification)" && screen !== "waiting" && screen !== "banned"
        ? { kind: "allow" }
        : { kind: "redirect", href: VERIFICATION_ROUTE };
  }
}

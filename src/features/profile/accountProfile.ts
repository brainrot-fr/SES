import type { User } from "@supabase/supabase-js";

export type OnboardingGender = "female" | "male";
export type VerificationStatus =
  | "unsubmitted"
  | "pending"
  | "approved"
  | "rejected"
  | "banned";

export type AccountProfile = {
  id: string;
  onboarding_gender: OnboardingGender | null;
  follower_confirmed: boolean;
  country_code: string | null;
  onboarding_completed_at: string | null;
  verification_status: VerificationStatus;
};

const verificationStatuses: VerificationStatus[] = [
  "unsubmitted",
  "pending",
  "approved",
  "rejected",
  "banned",
];

export function isAccountProfileComplete(profile: AccountProfile | null | undefined) {
  return (
    (profile?.onboarding_gender === "female" || profile?.onboarding_gender === "male") &&
    profile.follower_confirmed === true &&
    typeof profile.onboarding_completed_at === "string"
  );
}

export function isAccountProfile(value: unknown): value is AccountProfile {
  if (!value || typeof value !== "object") return false;
  const profile = value as Partial<AccountProfile>;
  return (
    typeof profile.id === "string" &&
    (profile.onboarding_gender === null ||
      profile.onboarding_gender === "female" ||
      profile.onboarding_gender === "male") &&
    typeof profile.follower_confirmed === "boolean" &&
    (profile.country_code === null || typeof profile.country_code === "string") &&
    (profile.onboarding_completed_at === null ||
      typeof profile.onboarding_completed_at === "string") &&
    verificationStatuses.includes(profile.verification_status as VerificationStatus)
  );
}

export function getDisplayName(user: Pick<User, "user_metadata" | "email"> | null | undefined) {
  const metadata = user?.user_metadata ?? {};
  const displayName =
    metadata.display_name ||
    metadata.username ||
    metadata.full_name ||
    metadata.name ||
    user?.email?.split("@")[0] ||
    "";
  return String(displayName).trim();
}

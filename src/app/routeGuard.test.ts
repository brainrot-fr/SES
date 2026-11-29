import { describe, expect, it } from "@jest/globals";
import type { AccountProfile } from "../features/profile/accountProfile";
import { decideRoute, type RouteGuardInput } from "./routeGuard";

const profile: AccountProfile = {
  id: "member-1",
  onboarding_gender: "female",
  follower_confirmed: true,
  country_code: null,
  onboarding_completed_at: "2026-01-01T00:00:00.000Z",
  verification_status: "unsubmitted",
};

const baseInput: RouteGuardInput = {
  languageReady: true,
  languageChosen: true,
  authReady: true,
  userId: "member-1",
  profileReady: true,
  profile,
  profileError: null,
  adminGender: null,
  adminLoading: false,
  adminError: null,
  group: "(app)",
  screen: "index",
};

describe("decideRoute", () => {
  it.each([
    ["unsubmitted", "index", { kind: "allow" }],
    ["rejected", "index", { kind: "allow" }],
    ["pending", "waiting", { kind: "allow" }],
    ["banned", "banned", { kind: "allow" }],
    ["approved", "index", { kind: "redirect", href: "/(app)/(tabs)" }],
  ] as const)(
    "maps %s members to the %s verification destination",
    (verificationStatus, screen, expected) => {
      expect(
        decideRoute({
          ...baseInput,
          group: "(verification)",
          screen,
          profile: { ...profile, verification_status: verificationStatus },
        }),
      ).toEqual(expected);
    },
  );

  it("waits until language and authentication state are ready", () => {
    expect(decideRoute({ ...baseInput, authReady: false })).toEqual({ kind: "wait" });
  });

  it("routes an unsubmitted or rejected member to verification", () => {
    expect(decideRoute(baseInput)).toEqual({ kind: "redirect", href: "/(verification)" });
    expect(
      decideRoute({
        ...baseInput,
        profile: { ...profile, verification_status: "rejected" },
      }),
    ).toEqual({ kind: "redirect", href: "/(verification)" });
  });

  it("sends pending and banned members only to their status screens", () => {
    expect(
      decideRoute({
        ...baseInput,
        profile: { ...profile, verification_status: "pending" },
      }),
    ).toEqual({ kind: "redirect", href: "/(verification)/waiting" });
    expect(
      decideRoute({
        ...baseInput,
        profile: { ...profile, verification_status: "banned" },
      }),
    ).toEqual({ kind: "redirect", href: "/(verification)/banned" });
  });

  it("allows approved members into the app and admins only when the RPC returns a gender", () => {
    const approved = { ...profile, verification_status: "approved" as const };
    expect(
      decideRoute({ ...baseInput, profile: approved }),
    ).toEqual({ kind: "allow" });
    expect(
      decideRoute({ ...baseInput, profile: approved, group: "(admin)", adminGender: "female" }),
    ).toEqual({ kind: "allow" });
    expect(
      decideRoute({ ...baseInput, profile: approved, group: "(admin)" }),
    ).toEqual({ kind: "redirect", href: "/(app)/(tabs)" });
    expect(
      decideRoute({
        ...baseInput,
        profile: approved,
        group: "(admin)",
        screen: "reports",
      }),
    ).toEqual({ kind: "redirect", href: "/(app)/(tabs)" });
    expect(
      decideRoute({
        ...baseInput,
        profile: approved,
        group: "(admin)",
        adminGender: "unknown",
      }),
    ).toEqual({ kind: "redirect", href: "/(app)/(tabs)" });
    expect(
      decideRoute({
        ...baseInput,
        profile: { ...profile, verification_status: "pending" },
        group: "(admin)",
        adminGender: "female",
      }),
    ).toEqual({ kind: "redirect", href: "/(verification)/waiting" });
  });

  it("sends incomplete profiles to the next onboarding step", () => {
    expect(
      decideRoute({
        ...baseInput,
        profile: { ...profile, onboarding_completed_at: null },
      }),
    ).toEqual({ kind: "redirect", href: "/(onboarding)/country" });
  });

  it("allows changing gender only when verification was rejected", () => {
    expect(
      decideRoute({
        ...baseInput,
        group: "(onboarding)",
        screen: "gender",
        profile: { ...profile, verification_status: "rejected" },
      }),
    ).toEqual({ kind: "allow" });
    expect(
      decideRoute({
        ...baseInput,
        group: "(onboarding)",
        screen: "gender",
        profile: { ...profile, verification_status: "pending" },
      }),
    ).toEqual({ kind: "redirect", href: "/(verification)/waiting" });
  });
});

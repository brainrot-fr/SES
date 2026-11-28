import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { supabase } from "../lib/supabase";
import {
  isAccountProfile,
  isAccountProfileComplete,
  type AccountProfile,
  type OnboardingGender,
} from "../features/profile/accountProfile";

export { getDisplayName, isAccountProfileComplete } from "../features/profile/accountProfile";

const PROFILE_CACHE_PREFIX = "ses-profile-cache-v2:";
const PROFILE_FIELDS =
  "id, onboarding_gender, follower_confirmed, country_code, onboarding_completed_at, verification_status";

type ProfileContextValue = {
  profile: AccountProfile | null;
  profileReady: boolean;
  profileError: unknown | null;
  cacheError: unknown | null;
  viewerGender: OnboardingGender | null;
  isProfileComplete: boolean;
  saveGender: (gender: OnboardingGender) => Promise<AccountProfile>;
  confirmFollower: () => Promise<AccountProfile>;
  completeOnboarding: (countryCode?: string | null) => Promise<AccountProfile>;
  retryProfileLoad: () => void;
};

type ProfileState = {
  userId: string | null;
  profile: AccountProfile | null;
  profileError: unknown | null;
  cacheError: unknown | null;
};

const emptyState: ProfileState = {
  userId: null,
  profile: null,
  profileError: null,
  cacheError: null,
};

const AccountProfileContext = createContext<ProfileContextValue | null>(null);

async function readCachedProfile(userId: string): Promise<AccountProfile | null> {
  const cached = await AsyncStorage.getItem(`${PROFILE_CACHE_PREFIX}${userId}`);
  if (!cached) return null;
  const parsed: unknown = JSON.parse(cached);
  return isAccountProfile(parsed) && parsed.id === userId ? parsed : null;
}

async function cacheProfile(profile: AccountProfile) {
  await AsyncStorage.setItem(
    `${PROFILE_CACHE_PREFIX}${profile.id}`,
    JSON.stringify(profile),
  );
}

export function AccountProfileProvider({
  userId,
  children,
}: React.PropsWithChildren<{ userId: string | null }>) {
  const [state, setState] = useState<ProfileState>(emptyState);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!userId) {
      return () => {
        active = false;
      };
    }

    const loadProfile = async () => {
      let cachedProfile: AccountProfile | null = null;
      let cacheReadError: unknown | null = null;
      try {
        cachedProfile = await readCachedProfile(userId);
      } catch (error) {
        cacheReadError = error;
      }

      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_FIELDS)
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        if (active) {
          setState({
            userId,
            profile: cachedProfile,
            profileError: error,
            cacheError: cacheReadError,
          });
        }
        return;
      }

      const profile = data ? (data as AccountProfile) : null;
      if (profile) {
        try {
          await cacheProfile(profile);
        } catch (cacheWriteError) {
          if (active) {
            setState({
              userId,
              profile,
              profileError: null,
              cacheError: cacheWriteError,
            });
          }
          return;
        }
      }

      if (active) {
        setState({
          userId,
          profile,
          profileError: null,
          cacheError: cacheReadError,
        });
      }
    };

    void loadProfile().catch((error: unknown) => {
      if (active) {
        setState({
          userId,
          profile: null,
          profileError: error,
          cacheError: null,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [userId, reloadKey]);

  const persistProfile = useCallback(
    async (changes: Partial<AccountProfile>) => {
      if (!userId) throw new Error("Sign in to save your account profile.");

      const { data: updatedProfile, error: updateError } = await supabase
        .from("profiles")
        .update(changes)
        .eq("id", userId)
        .select(PROFILE_FIELDS)
        .maybeSingle();

      if (updateError) throw updateError;

      let profile = updatedProfile as AccountProfile | null;
      if (!profile) {
        const { data: insertedProfile, error: insertError } = await supabase
          .from("profiles")
          .insert({ id: userId, ...changes })
          .select(PROFILE_FIELDS)
          .single();
        if (insertError) throw insertError;
        profile = insertedProfile as AccountProfile;
      }

      let cacheError: unknown | null = null;
      try {
        await cacheProfile(profile);
      } catch (error) {
        cacheError = error;
      }
      setState({
        userId,
        profile,
        profileError: null,
        cacheError,
      });
      return profile;
    },
    [userId],
  );

  const saveGender = useCallback(
    (gender: OnboardingGender) => {
      if (gender !== "female" && gender !== "male") {
        throw new Error("Choose a gender to continue.");
      }
      return persistProfile({ onboarding_gender: gender });
    },
    [persistProfile],
  );
  const confirmFollower = useCallback(
    () => persistProfile({ follower_confirmed: true }),
    [persistProfile],
  );
  const completeOnboarding = useCallback(
    (countryCode: string | null = null) => {
      const normalizedCountry = countryCode?.toUpperCase() ?? null;
      if (normalizedCountry !== null && !/^[A-Z]{2}$/.test(normalizedCountry)) {
        throw new Error("Choose a two-letter country code or continue without one.");
      }
      return persistProfile({
        country_code: normalizedCountry,
        onboarding_completed_at: new Date().toISOString(),
      });
    },
    [persistProfile],
  );
  const retryProfileLoad = useCallback(() => setReloadKey((key) => key + 1), []);

  const profile = state.userId === userId ? state.profile : null;
  const profileReady = !userId || state.userId === userId;
  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      profileReady,
      profileError: state.userId === userId ? state.profileError : null,
      cacheError: state.userId === userId ? state.cacheError : null,
      viewerGender: profile?.onboarding_gender ?? null,
      isProfileComplete: isAccountProfileComplete(profile),
      saveGender,
      confirmFollower,
      completeOnboarding,
      retryProfileLoad,
    }),
    [
      profile,
      profileReady,
      state.userId,
      state.profileError,
      state.cacheError,
      userId,
      saveGender,
      confirmFollower,
      completeOnboarding,
      retryProfileLoad,
    ],
  );

  return (
    <AccountProfileContext.Provider value={value}>
      {children}
    </AccountProfileContext.Provider>
  );
}

export function useAccountProfile() {
  const context = useContext(AccountProfileContext);
  if (!context) throw new Error("useAccountProfile must be used inside AccountProfileProvider.");
  return context;
}

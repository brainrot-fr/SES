import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { AccountProfileProvider } from "./AccountProfileProvider";
import {
  deleteAccount,
  getCurrentSession,
  isAnonymousUser,
  listenForAuthRedirect,
  resendConfirmation,
  sendPasswordReset,
  signInWithGoogle,
  signInWithPassword,
  signOut,
  signUpWithPassword,
} from "../features/auth/authSession";
import { supabase } from "../lib/supabase";

type AuthContextValue = {
  ready: boolean;
  session: Session | null;
  user: User | null;
  isAnonymous: boolean;
  authError: unknown | null;
  adminGender: string | null;
  adminLoading: boolean;
  adminError: unknown | null;
  signIn: typeof signInWithPassword;
  signInGoogle: typeof signInWithGoogle;
  signUp: typeof signUpWithPassword;
  resetPassword: typeof sendPasswordReset;
  resendConfirmation: typeof resendConfirmation;
  signOut: typeof signOut;
  deleteAccount: typeof deleteAccount;
};

type AdminState = {
  userId: string;
  gender: "female" | "male" | null;
  loading: boolean;
  error: unknown | null;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [authError, setAuthError] = useState<unknown | null>(null);
  const [adminState, setAdminState] = useState<AdminState | null>(null);

  useEffect(() => {
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setReady(true);
        setAuthError(null);
      }
    });

    void getCurrentSession()
      .then((currentSession) => {
        if (active) setSession(currentSession);
      })
      .catch((error: unknown) => {
        if (active) setAuthError(error);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    const stopListening = listenForAuthRedirect(
      (callbackSession) => {
        setSession(callbackSession);
        setAuthError(null);
      },
      (error) => setAuthError(error),
    );

    return () => {
      active = false;
      subscription.unsubscribe();
      stopListening();
    };
  }, []);

  const user = session?.user ?? null;
  const isAnonymous = isAnonymousUser(user);
  const profileUserId = ready && user && !isAnonymous ? user.id : null;
  const currentAdminState =
    adminState?.userId === profileUserId ? adminState : null;
  const adminGender = currentAdminState?.gender ?? null;
  const adminLoading = Boolean(profileUserId && (!currentAdminState || currentAdminState.loading));
  const adminError = currentAdminState?.error ?? null;

  useEffect(() => {
    let active = true;
    if (!profileUserId) return () => {
      active = false;
    };

    void (async () => {
      try {
        const { data, error } = await supabase.rpc("am_i_admin");
        if (error) throw error;
        if (active) {
          setAdminState({
            userId: profileUserId,
            gender: data === "female" || data === "male" ? data : null,
            loading: false,
            error: null,
          });
        }
      } catch (error) {
        if (active) {
          setAdminState({
            userId: profileUserId,
            gender: null,
            loading: false,
            error,
          });
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [profileUserId]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      session,
      user,
      isAnonymous,
      authError,
      adminGender,
      adminLoading,
      adminError,
      signIn: signInWithPassword,
      signInGoogle: signInWithGoogle,
      signUp: signUpWithPassword,
      resetPassword: sendPasswordReset,
      resendConfirmation,
      signOut,
      deleteAccount,
    }),
    [
      ready,
      session,
      user,
      isAnonymous,
      authError,
      adminGender,
      adminLoading,
      adminError,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      <AccountProfileProvider userId={profileUserId}>
        {children}
      </AccountProfileProvider>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}

import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";

export const AUTH_CALLBACK_URL = "ses://auth-callback";
const exchangedCodes = new Set<string>();

WebBrowser.maybeCompleteAuthSession();

export function isAnonymousUser(user: User | null | undefined) {
  return user?.is_anonymous === true;
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function exchangeAuthCode(code: string): Promise<Session | null> {
  if (exchangedCodes.has(code)) return null;
  exchangedCodes.add(code);
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    exchangedCodes.delete(code);
    throw error;
  }
  return data.session;
}

export async function signUpWithPassword(
  username: string,
  email: string,
  password: string,
) {
  const trimmedUsername = username.trim();
  if (trimmedUsername.length < 2 || trimmedUsername.length > 40) {
    throw new Error("Username must be between 2 and 40 characters.");
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { username: trimmedUsername, display_name: trimmedUsername },
      emailRedirectTo: AUTH_CALLBACK_URL,
    },
  });
  if (error) throw error;
  return { confirmationRequired: !data.session };
}

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.session;
}

export async function sendPasswordReset(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: AUTH_CALLBACK_URL,
  });
  if (error) throw error;
}

export async function resendConfirmation(email: string) {
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: AUTH_CALLBACK_URL },
  });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: AUTH_CALLBACK_URL, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Google sign-in did not return an authorization URL.");

  const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_CALLBACK_URL);
  if (result.type !== "success") return null;

  const callback = new URL(result.url);
  const authError =
    callback.searchParams.get("error_description") || callback.searchParams.get("error");
  if (authError) throw new Error(authError);
  const code = callback.searchParams.get("code");
  if (!code) throw new Error("Google sign-in callback did not include a PKCE code.");
  return exchangeAuthCode(code);
}

export function listenForAuthRedirect(
  onSession: (session: Session) => void,
  onError: (error: unknown) => void,
) {
  const handledUrls = new Set<string>();
  let active = true;
  const processUrl = async (url: string) => {
    if (!url.startsWith(AUTH_CALLBACK_URL) || handledUrls.has(url)) return;
    handledUrls.add(url);
    try {
      const callback = new URL(url);
      const authError =
        callback.searchParams.get("error_description") || callback.searchParams.get("error");
      if (authError) throw new Error(authError);
      const code = callback.searchParams.get("code");
      if (!code) return;
      const session = await exchangeAuthCode(code);
      if (active && session) onSession(session);
    } catch (error) {
      if (active) onError(error);
    }
  };

  const subscription = Linking.addEventListener("url", ({ url }) => {
    void processUrl(url);
  });
  void Linking.getInitialURL().then((url) => {
    if (url) return processUrl(url);
    return undefined;
  }).catch(onError);

  return () => {
    active = false;
    subscription.remove();
  };
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
}

export async function deleteAccount() {
  const { error } = await supabase.functions.invoke("delete-account");
  if (error) throw error;
  await signOut();
}

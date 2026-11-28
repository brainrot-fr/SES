import { useFonts } from "expo-font";
import { Stack, useRouter, useSegments, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { AuthProvider, useAuth } from "../providers/AuthProvider";
import { useAccountProfile } from "../providers/AccountProfileProvider";
import { LanguageProvider, useLang } from "../providers/LanguageProvider";
import { ToastProvider, useToast } from "../components/ui/Toast";
import { ThemeProvider, useTheme } from "../theme/ThemeProvider";
import { decideRoute } from "./routeGuard";

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    IndopakNastaliq: require("../../assets/fonts/Indopak-Nastaleeq.ttf"),
  });

  if (fontError) throw fontError;
  if (!fontsLoaded) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments() as string[];
  const {
    ready: languageReady,
    hasChosenLanguage,
    storageError: languageStorageError,
    t,
  } = useLang();
  const {
    ready: authReady,
    user,
    isAnonymous,
    adminGender,
    adminLoading,
    adminError,
  } = useAuth();
  const {
    profile,
    profileReady,
    profileError,
    cacheError,
  } = useAccountProfile();
  const { showToast } = useToast();
  const { theme, storageError: themeStorageError } = useTheme();
  const lastAdminError = useRef<unknown | null>(null);
  const lastLocalDataError = useRef<unknown | null>(null);
  const localDataError = cacheError ?? themeStorageError ?? languageStorageError;
  const group = segments[0] ?? "";
  const screen = segments[1] ?? "";
  const userId = user && !isAnonymous ? user.id : null;
  const decision = decideRoute({
    languageReady,
    languageChosen: hasChosenLanguage,
    authReady,
    userId,
    profileReady,
    profile,
    profileError,
    adminGender,
    adminLoading,
    adminError,
    group,
    screen,
  });
  const redirectHref = decision.kind === "redirect" ? decision.href : null;
  const toastKey = decision.kind === "redirect" ? decision.toastKey : undefined;
  const navigationPending = decision.kind !== "allow";

  useEffect(() => {
    if (!redirectHref) return;
    if (toastKey && adminError && lastAdminError.current !== adminError) {
      lastAdminError.current = adminError;
      showToast(t(toastKey));
    }
    router.replace(redirectHref as Href);
  }, [redirectHref, toastKey, router, adminError, showToast, t]);

  useEffect(() => {
    if (!localDataError) {
      lastLocalDataError.current = null;
      return;
    }
    if (lastLocalDataError.current === localDataError) return;
    lastLocalDataError.current = localDataError;
    showToast(t("localDataError"));
  }, [localDataError, showToast, t]);

  return (
    <>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={{ headerShown: false }} />
      {navigationPending ? (
        <View style={[styles.guardOverlay, { backgroundColor: theme.colors.background }]}>
          <ActivityIndicator color={theme.colors.primary} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  guardOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});

import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { TextField } from "../../components/ui/TextField";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useLang } from "../../providers/LanguageProvider";
import { useAuth } from "../../providers/AuthProvider";
import { useTheme } from "../../theme/ThemeProvider";

type FormMode = "sign-in" | "sign-up" | "reset";

export default function SignInScreen() {
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const { authError, signIn, signInGoogle, signUp, resetPassword, resendConfirmation } = useAuth();
  const [mode, setMode] = useState<FormMode>("sign-in");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const run = async (operation: () => Promise<void>) => {
    setBusy(true);
    setErrorMessage("");
    try {
      await operation();
    } catch (error) {
      setErrorMessage(friendlyError(error, t));
    } finally {
      setBusy(false);
    }
  };

  const submit = () => run(async () => {
    if (mode === "reset") {
      await resetPassword(email.trim());
      showToast(t("authResetSent"));
      setMode("sign-in");
      return;
    }
    if (mode === "sign-up") {
      if (username.trim().length < 2) {
        setErrorMessage(t("authUsernameTooShort"));
        return;
      }
      const result = await signUp(username, email.trim(), password);
      if (result.confirmationRequired) {
        setConfirmationRequired(true);
        return;
      }
      router.replace("/(onboarding)/gender" as Href);
      return;
    }
    await signIn(email.trim(), password);
    router.replace("/(onboarding)/gender" as Href);
  });

  const googleSignIn = () => run(async () => {
    const session = await signInGoogle();
    if (session) router.replace("/(onboarding)/gender" as Href);
  });

  const resendEmail = () => run(async () => {
    await resendConfirmation(email.trim());
    showToast(t("authConfirmationResent"));
  });

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <Text variant="title">
            {confirmationRequired ? t("authConfirmationTitle") : mode === "sign-up" ? t("authCreateAccount") : mode === "reset" ? t("authForgotPassword") : t("signInTitle")}
          </Text>
          <ThemeToggleButton />
          {authError ? (
            <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
              {friendlyError(authError, t)}
            </Text>
          ) : null}
          {confirmationRequired ? (
            <>
              <Text>{t("authConfirmationDescription")} {email}</Text>
              {errorMessage ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{errorMessage}</Text> : null}
              <Button onPress={() => void resendEmail()} busy={busy} variant="outline">
                {t("authResendConfirmation")}
              </Button>
              <Button onPress={() => setConfirmationRequired(false)} variant="ghost">
                {t("signInSubmit")}
              </Button>
            </>
          ) : (
            <>
              {mode === "sign-up" ? (
                <TextField
                  label={t("authUsernameLabel")}
                  placeholder={t("authUsernamePlaceholder")}
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="words"
                  maxLength={40}
                  editable={!busy}
                />
              ) : null}
              <TextField
                label={t("authEmailLabel")}
                placeholder={t("authUpgradeEmailPlaceholder")}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                textContentType="emailAddress"
                editable={!busy}
              />
              {mode !== "reset" ? (
                <TextField
                  label={t("authPasswordLabel")}
                  placeholder={t("authPasswordPlaceholder")}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  autoComplete={mode === "sign-up" ? "new-password" : "password"}
                  textContentType={mode === "sign-up" ? "newPassword" : "password"}
                  editable={!busy}
                />
              ) : null}
              {errorMessage ? <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{errorMessage}</Text> : null}
              <Button onPress={() => void submit()} busy={busy}>
                {mode === "sign-up" ? t("authCreateAccount") : mode === "reset" ? t("authResetPassword") : t("signInSubmit")}
              </Button>
              {mode === "sign-in" ? (
                <Button variant="ghost" onPress={() => setMode("reset")}>
                  {t("authForgotPassword")}
                </Button>
              ) : null}
              {mode !== "reset" ? (
                <>
                  <Button variant="outline" onPress={() => void googleSignIn()} busy={busy}>
                    {t("googleSignIn")}
                  </Button>
                  <Button
                    variant="ghost"
                    onPress={() => {
                      setErrorMessage("");
                      setMode(mode === "sign-in" ? "sign-up" : "sign-in");
                    }}
                  >
                    {mode === "sign-in" ? t("authNeedAccount") : t("authHaveAccount")}
                  </Button>
                </>
              ) : (
                <Button variant="ghost" onPress={() => setMode("sign-in")}>
                  {t("signInSubmit")}
                </Button>
              )}
            </>
          )}
        </Card>
        <View style={styles.notice}><Text variant="caption">{t("authDataNotice")}</Text></View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24, gap: 12 },
  card: { gap: 16 },
  notice: { paddingHorizontal: 8 },
});

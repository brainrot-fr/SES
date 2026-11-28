import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { TextField } from "../../components/ui/TextField";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useLang } from "../../providers/LanguageProvider";

export default function CountryOnboardingScreen() {
  const router = useRouter();
  const { t } = useLang();
  const { showToast } = useToast();
  const { profile, completeOnboarding } = useAccountProfile();
  const [countryCode, setCountryCode] = useState(profile?.country_code ?? "");
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    try {
      await completeOnboarding(countryCode.trim() || null);
      router.replace("/(verification)" as Href);
    } catch (error) {
      showToast(friendlyError(error, t, "accountSaveProfileError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
          <ThemeToggleButton />
          <Text variant="caption">{t("accountSetupEyebrow")}</Text>
          <Text variant="title">{t("accountCountryTitle")}</Text>
          <Text>{t("accountCountryCopy")}</Text>
          <TextField
            label={t("accountCountryLabel")}
            placeholder={t("accountCountryCodePlaceholder")}
            value={countryCode}
            onChangeText={(value) => setCountryCode(value.replace(/[^a-z]/gi, "").slice(0, 2).toUpperCase())}
            autoCapitalize="characters"
            maxLength={2}
            editable={!busy}
          />
          <Text variant="caption">{t("accountCountryCodeHelp")}</Text>
          <Text variant="caption">{t("accountCountryDateRule")}</Text>
          <Button onPress={() => void finish()} busy={busy}>
            {countryCode.trim() ? t("accountSaveFinish") : t("accountSkipCountry")}
          </Button>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
});

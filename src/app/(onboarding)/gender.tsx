import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useLang } from "../../providers/LanguageProvider";
import type { OnboardingGender } from "../../features/profile/accountProfile";

export default function GenderOnboardingScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const { t } = useLang();
  const { showToast } = useToast();
  const { profile, saveGender } = useAccountProfile();
  const [gender, setGender] = useState<OnboardingGender | null>(profile?.onboarding_gender ?? null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirmGender = async () => {
    if (!gender) return;
    setBusy(true);
    try {
      await saveGender(gender);
      setDialogOpen(false);
      router.replace(
        (params.returnTo === "verification"
          ? "/(verification)"
          : "/(onboarding)/confirmation") as Href,
      );
    } catch (error) {
      showToast(friendlyError(error, t, "accountSaveStepError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <ThemeToggleButton />
          <Text variant="caption">{t("accountSetupEyebrow")}</Text>
          <Text variant="title">{t("accountGenderTitle")}</Text>
          <Text>{t("accountGenderCopy")}</Text>
          <Text variant="label">{t("accountGenderLabel")}</Text>
          <View style={styles.choices}>
            <Button
              variant={gender === "female" ? "default" : "outline"}
              onPress={() => setGender("female")}
            >
              {t("accountGirl")}
            </Button>
            <Button
              variant={gender === "male" ? "default" : "outline"}
              onPress={() => setGender("male")}
            >
              {t("accountBoy")}
            </Button>
          </View>
          <Text variant="caption">{t("accountGenderHelper")}</Text>
          <Button onPress={() => setDialogOpen(true)} disabled={!gender}>
            {t("accountContinue")}
          </Button>
        </Card>
      </ScrollView>
      <ConfirmDialog
        visible={dialogOpen}
        title={t("onboardingGenderConfirmTitle")}
        message={t("onboardingGenderConfirmMessage")}
        confirmLabel={t("onboardingGenderConfirm")}
        cancelLabel={t("onboardingGenderCancel")}
        onClose={() => setDialogOpen(false)}
        onConfirm={() => void confirmGender()}
        busy={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
  choices: { flexDirection: "row", gap: 12 },
});

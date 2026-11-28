import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export default function FollowerConfirmationScreen() {
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const { confirmFollower } = useAccountProfile();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await confirmFollower();
      router.replace("/(onboarding)/country" as Href);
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
          <Text variant="title">{t("accountConfirmationTitle")}</Text>
          <Text>{t("accountConfirmationCopy")}</Text>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked }}
            onPress={() => setChecked((value) => !value)}
            style={styles.confirmation}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: checked ? theme.colors.primary : theme.colors.hairline,
                  backgroundColor: checked ? theme.colors.primary : "transparent",
                },
              ]}
            >
              {checked ? <Text style={{ color: theme.colors.onPrimary }}>✓</Text> : null}
            </View>
            <Text style={styles.statement}>{t("accountFollowerStatement")}</Text>
          </Pressable>
          <Text variant="caption">{t("accountConfirmationRequired")}</Text>
          <Button onPress={() => void confirm()} disabled={!checked} busy={busy}>
            {t("accountConfirmContinue")}
          </Button>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
  confirmation: { minHeight: 44, flexDirection: "row", alignItems: "flex-start", gap: 12 },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  statement: { flex: 1 },
});

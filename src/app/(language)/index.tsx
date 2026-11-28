import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useLang, type Language } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export default function LanguageScreen() {
  const router = useRouter();
  const { lang, t, chooseLang } = useLang();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  const selectLanguage = async (nextLanguage: Language) => {
    setBusy(true);
    try {
      await chooseLang(nextLanguage);
      router.replace("/(auth)/sign-in" as Href);
    } catch (error) {
      showToast(friendlyError(error, t));
    } finally {
      setBusy(false);
    }
  };

  const onToggleTheme = async () => {
    try {
      await toggleTheme();
    } catch (error) {
      showToast(friendlyError(error, t));
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Text variant="title">{t("appTitle")}</Text>
          <Text>{t("obChoose")}</Text>
          <View style={styles.actions}>
            <Button
              onPress={() => void selectLanguage("en")}
              busy={busy && lang === "en"}
              variant={lang === "en" ? "default" : "outline"}
            >
              {t("obEnglish")}
            </Button>
            <Button
              onPress={() => void selectLanguage("ur")}
              busy={busy && lang === "ur"}
              variant={lang === "ur" ? "default" : "outline"}
            >
              {t("obUrdu")}
            </Button>
          </View>
          <Button
            variant="ghost"
            onPress={() => void onToggleTheme()}
            accessibilityLabel={t("themeToggle")}
          >
            {theme.scheme === "dark" ? t("toLightMode") : t("toDarkMode")}
          </Button>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 20 },
  actions: { gap: 12 },
});

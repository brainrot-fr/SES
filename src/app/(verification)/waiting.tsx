import { useCallback } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export default function VerificationWaitingScreen() {
  const { t } = useLang();
  const { retryProfileLoad } = useAccountProfile();
  const { theme } = useTheme();

  useFocusEffect(
    useCallback(() => {
      retryProfileLoad();
      const interval = setInterval(retryProfileLoad, 30_000);
      return () => clearInterval(interval);
    }, [retryProfileLoad]),
  );

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <View style={styles.indicator}>
            <ActivityIndicator size="large" color={theme.colors.primary} />
          </View>
          <Text variant="title">{t("verificationWaitingTitle")}</Text>
          <Text>{t("verificationWaitingCopy")}</Text>
          <Text variant="caption">{t("verificationWaitingNoTimeline")}</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
  indicator: { alignItems: "flex-start", paddingVertical: 8 },
});

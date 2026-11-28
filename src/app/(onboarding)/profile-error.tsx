import { ScrollView, StyleSheet } from "react-native";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useLang } from "../../providers/LanguageProvider";

export default function ProfileErrorScreen() {
  const { t } = useLang();
  const { retryProfileLoad } = useAccountProfile();
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <ThemeToggleButton />
          <Text variant="title">{t("accountProfileErrorTitle")}</Text>
          <Text accessibilityRole="alert">{t("accountProfileError")}</Text>
          <Button onPress={retryProfileLoad}>{t("accountTryAgain")}</Button>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
});

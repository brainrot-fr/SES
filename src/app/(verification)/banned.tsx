import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/Dialog";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { useToast } from "../../components/ui/Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useAuth } from "../../providers/AuthProvider";
import { useLang } from "../../providers/LanguageProvider";

export default function VerificationBannedScreen() {
  const { t } = useLang();
  const { showToast } = useToast();
  const { signOut, deleteAccount } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch (error) {
      showToast(friendlyError(error, t, "verificationSignOutFailed"));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    try {
      await deleteAccount();
      setDialogOpen(false);
    } catch (error) {
      showToast(friendlyError(error, t, "verificationDeleteFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Text variant="title">{t("verificationBannedTitle")}</Text>
          <Text>{t("verificationBannedCopy")}</Text>
          <Button variant="outline" onPress={() => void handleSignOut()} busy={busy}>
            {t("verificationSignOut")}
          </Button>
          <Button
            variant="destructive"
            onPress={() => setDialogOpen(true)}
            disabled={busy}
          >
            {t("verificationDeleteAccount")}
          </Button>
        </Card>
      </ScrollView>
      <ConfirmDialog
        visible={dialogOpen}
        title={t("verificationDeleteConfirmTitle")}
        message={t("verificationDeleteConfirmCopy")}
        confirmLabel={t("verificationDeleteAccount")}
        cancelLabel={t("settingsDeleteCancel")}
        confirmVariant="destructive"
        onClose={() => setDialogOpen(false)}
        onConfirm={() => void handleDeleteAccount()}
        busy={busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
});

import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { AdminShell } from "../../components/admin/AdminShell";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Text } from "../../components/ui/Text";
import { TextField } from "../../components/ui/TextField";
import { useToast } from "../../components/ui/Toast";
import {
  adminErrorMessage,
  fetchReports,
  resolveReport,
  type ReportAction,
  type ReportGroup,
  type ReportReason,
} from "../../features/admin/adminApi";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

type ReportDialog = { postId: string; action: ReportAction };

const reportReasonKeys: Record<ReportReason, "adminReasonSpam" | "adminReasonHarassment" | "adminReasonInappropriate"> = {
  spam: "adminReasonSpam",
  harassment: "adminReasonHarassment",
  inappropriate: "adminReasonInappropriate",
};

export default function AdminReportsScreen() {
  const { t } = useLang();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const [reports, setReports] = useState<ReportGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [dialog, setDialog] = useState<ReportDialog | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const focusedRef = useRef(false);

  const loadReports = useCallback(async () => {
    if (!focusedRef.current) return;
    setLoading(true);
    setFailure(null);
    setReports([]);
    try {
      const nextReports = await fetchReports();
      if (focusedRef.current) setReports(nextReports);
    } catch (error) {
      if (focusedRef.current) {
        setFailure(adminErrorMessage(error, t, "adminReportsLoadFailed"));
      }
    } finally {
      if (focusedRef.current) setLoading(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      void loadReports();
      return () => {
        focusedRef.current = false;
        setReports([]);
        setDialog(null);
        setReason("");
      };
    }, [loadReports]),
  );

  const openDialog = (postId: string, action: ReportAction) => {
    setDialog({ postId, action });
    setReason("");
    setReasonError(false);
    setDialogError(null);
  };

  const closeDialog = () => {
    if (busy) return;
    setDialog(null);
    setReason("");
    setReasonError(false);
    setDialogError(null);
  };

  const confirmAction = async () => {
    if (!dialog || busy) return;
    const actionReason =
      dialog.action === "dismiss" ? t("adminDismissReason") : reason.trim();
    if (!actionReason) {
      setReasonError(true);
      return;
    }

    setBusy(true);
    setDialogError(null);
    try {
      await resolveReport(dialog.postId, dialog.action, actionReason);
      setDialog(null);
      setReason("");
      setReasonError(false);
      await loadReports();
    } catch (error) {
      const message = adminErrorMessage(error, t, "adminReportActionFailed");
      setDialogError(message);
      showToast(message);
    } finally {
      setBusy(false);
    }
  };

  const reasonSummary = (report: ReportGroup) => {
    const counts = new Map<ReportReason, number>();
    for (const item of report.reasons) counts.set(item, (counts.get(item) ?? 0) + 1);
    return [...counts].map(([item, count]) =>
      `${t(reportReasonKeys[item])} (${count})`,
    ).join(", ");
  };

  return (
    <AdminShell activeSection="reports">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="title">{t("adminReportsTitle")}</Text>
        {loading ? (
          <View style={styles.status}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text>{t("adminReportsLoading")}</Text>
          </View>
        ) : failure ? (
          <View style={styles.status}>
            <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>{failure}</Text>
            <Button variant="outline" onPress={() => void loadReports()}>
              {t("adminRetry")}
            </Button>
          </View>
        ) : reports.length === 0 ? (
          <Text style={styles.empty}>{t("adminReportsEmpty")}</Text>
        ) : (
          reports.map((report) => (
            <View
              key={report.postId}
              style={[styles.report, { borderBottomColor: theme.colors.hairline }]}
            >
              <View style={styles.preview}>
                {report.mediaUrl ? (
                  <Image
                    source={{ uri: report.mediaUrl }}
                    contentFit="cover"
                    accessibilityLabel={t("adminReportedMediaPreview")}
                    style={[styles.media, { borderRadius: theme.radii.sm }]}
                  />
                ) : null}
                <View style={styles.postText}>
                  <Text numberOfLines={5}>{report.body || t("adminEmptyPost")}</Text>
                </View>
              </View>
              <Text variant="label" style={{ color: theme.colors.primary }}>
                {t("adminReportCount", { count: report.reportCount })}
              </Text>
              <Text variant="caption">
                {t("adminReportReasons")}: {reasonSummary(report)}
              </Text>
              <View style={styles.actions}>
                <Button
                  variant="outline"
                  disabled={busy}
                  onPress={() => openDialog(report.postId, "dismiss")}
                >
                  {t("adminDismiss")}
                </Button>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => openDialog(report.postId, "remove_post")}
                  style={styles.dangerAction}
                >
                  <Text style={{ color: theme.colors.danger, fontWeight: "600" }}>
                    {t("adminRemovePost")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => openDialog(report.postId, "ban_author")}
                  style={styles.dangerAction}
                >
                  <Text style={{ color: theme.colors.danger, fontWeight: "600" }}>
                    {t("adminBanAuthor")}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <Dialog
        visible={dialog !== null}
        title={
          dialog?.action === "dismiss"
            ? t("adminDismissConfirmTitle")
            : dialog?.action === "remove_post"
              ? t("adminRemoveConfirmTitle")
              : t("adminBanConfirmTitle")
        }
        message={
          dialog?.action === "dismiss"
            ? t("adminDismissConfirmCopy")
            : dialog?.action === "remove_post"
              ? t("adminRemoveConfirmCopy")
              : t("adminBanConfirmCopy")
        }
        onClose={closeDialog}
      >
        {dialog && dialog.action !== "dismiss" ? (
          <TextField
            label={t("adminActionReason")}
            value={reason}
            onChangeText={(value) => {
              setReason(value);
              if (value.trim()) setReasonError(false);
            }}
            placeholder={t("adminActionReasonPlaceholder")}
            multiline
            maxLength={500}
            editable={!busy}
            error={reasonError ? t("adminReasonRequired") : undefined}
          />
        ) : null}
        {dialogError ? (
          <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
            {dialogError}
          </Text>
        ) : null}
        <View style={styles.dialogActions}>
          <Button variant="outline" onPress={closeDialog} disabled={busy}>
            {t("adminCancel")}
          </Button>
          <Button
            variant={dialog?.action === "dismiss" ? "default" : "destructive"}
            busy={busy}
            onPress={() => void confirmAction()}
          >
            {dialog?.action === "dismiss"
              ? t("adminDismiss")
              : dialog?.action === "remove_post"
                ? t("adminRemovePost")
                : t("adminBanAuthor")}
          </Button>
        </View>
      </Dialog>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20, paddingBottom: 32 },
  status: { alignItems: "flex-start", gap: 14, paddingVertical: 24 },
  empty: { paddingVertical: 24 },
  report: { gap: 12, paddingVertical: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  preview: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  media: { width: 96, height: 96, borderRadius: 8 },
  postText: { flex: 1, minWidth: 0 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  dangerAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});

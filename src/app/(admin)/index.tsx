import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Image } from "expo-image";
import * as ScreenCapture from "expo-screen-capture";
import { useFocusEffect } from "expo-router";
import { AdminShell } from "../../components/admin/AdminShell";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { Text } from "../../components/ui/Text";
import { useToast } from "../../components/ui/Toast";
import {
  adminErrorMessage,
  decideVerification,
  fetchNextVerification,
  type VerificationDecision,
  type VerificationRequest,
} from "../../features/admin/adminApi";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

type RejectionReason =
  | "photo_unclear"
  | "paper_text_wrong"
  | "gender_mismatch"
  | "other";

const rejectionReasons: {
  value: RejectionReason;
  key:
    | "verificationReasonPhotoUnclear"
    | "verificationReasonPaperTextWrong"
    | "verificationReasonGenderMismatch"
    | "verificationReasonOther";
}[] = [
  { value: "photo_unclear", key: "verificationReasonPhotoUnclear" },
  { value: "paper_text_wrong", key: "verificationReasonPaperTextWrong" },
  { value: "gender_mismatch", key: "verificationReasonGenderMismatch" },
  { value: "other", key: "verificationReasonOther" },
];

export default function AdminVerificationScreen() {
  const { t } = useLang();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const [request, setRequest] = useState<VerificationRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const [rejectDialogVisible, setRejectDialogVisible] = useState(false);
  const [selectedReason, setSelectedReason] = useState<RejectionReason | null>(null);
  const focusedRef = useRef(false);
  const autoRefreshRequestId = useRef<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setFailure(null);
    setEmpty(false);
    setRequest(null);
    setPhotoUnavailable(false);
    try {
      const nextRequest = await fetchNextVerification();
      if (!focusedRef.current) return;
      setRequest(nextRequest);
      setEmpty(nextRequest === null);
    } catch (error) {
      if (focusedRef.current) {
        setFailure(adminErrorMessage(error, t, "adminQueueLoadFailed"));
      }
    } finally {
      if (focusedRef.current) setLoading(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      let preventSettled = false;
      let preventSucceeded = false;
      let released = false;
      focusedRef.current = true;

      const releaseCapture = async () => {
        if (!preventSucceeded || released) return;
        released = true;
        try {
          await ScreenCapture.allowScreenCaptureAsync();
        } catch {
          showToast(t("adminScreenCaptureReleaseFailed"));
        }
      };

      void ScreenCapture.preventScreenCaptureAsync()
        .then(() => {
          preventSettled = true;
          preventSucceeded = true;
          if (!focused) void releaseCapture();
        })
        .catch(() => {
          preventSettled = true;
          if (focused) showToast(t("adminScreenCaptureUnavailable"));
        });

      void loadQueue();
      return () => {
        focused = false;
        focusedRef.current = false;
        setRequest(null);
        setRejectDialogVisible(false);
        setSelectedReason(null);
        if (preventSettled) void releaseCapture();
      };
    }, [loadQueue, showToast, t]),
  );

  const review = async (
    decision: VerificationDecision,
    reason?: RejectionReason,
  ) => {
    if (!request || busy) return;
    const requestId = request.id;
    setBusy(true);
    setFailure(null);
    setRequest(null);
    setPhotoUnavailable(false);
    setRejectDialogVisible(false);
    setSelectedReason(null);
    try {
      await decideVerification(requestId, decision, reason);
    } catch (error) {
      if (focusedRef.current) {
        setFailure(adminErrorMessage(error, t, "adminDecisionFailed"));
      }
      setBusy(false);
      return;
    }
    setBusy(false);
    await loadQueue();
  };

  const handlePhotoError = () => {
    if (!request) return;
    if (autoRefreshRequestId.current !== request.id) {
      autoRefreshRequestId.current = request.id;
      void loadQueue();
      return;
    }
    setPhotoUnavailable(true);
  };

  const retryPhoto = () => {
    autoRefreshRequestId.current = null;
    void loadQueue();
  };

  return (
    <AdminShell activeSection="verification">
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="title">{t("adminVerificationTitle")}</Text>
        {loading || busy ? (
          <View style={styles.status}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text>{busy ? t("adminDecisionInProgress") : t("adminQueueLoading")}</Text>
          </View>
        ) : failure ? (
          <View style={styles.status}>
            <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
              {failure}
            </Text>
            <Button variant="outline" onPress={() => void loadQueue()}>
              {t("adminRetry")}
            </Button>
          </View>
        ) : empty ? (
          <Text style={styles.empty}>{t("adminQueueEmpty")}</Text>
        ) : request ? (
          <View style={styles.request}>
            {photoUnavailable ? (
              <View style={styles.photoFailure}>
                <Text accessibilityRole="alert" style={{ color: theme.colors.danger }}>
                  {t("adminPhotoUnavailable")}
                </Text>
                <Button variant="outline" onPress={retryPhoto}>
                  {t("adminRefreshPhoto")}
                </Button>
              </View>
            ) : (
              <Image
                source={{ uri: request.photoUrl }}
                cachePolicy="none"
                contentFit="contain"
                accessibilityLabel={t("adminVerificationPhoto")}
                onError={handlePhotoError}
                style={[styles.photo, { borderRadius: theme.radii.sm }]}
              />
            )}
            <Text variant="label">{t("adminMemberName")}</Text>
            <Text>{request.displayName || t("adminUnknownMember")}</Text>
            <Text variant="label">{t("adminExpectedCode")}</Text>
            <Text
              style={[
                styles.code,
                { color: theme.colors.textLarge, fontFamily: theme.fonts.body },
              ]}
            >
              {request.code}
            </Text>
            <View style={styles.actions}>
              <Button
                variant="destructive"
                onPress={() => {
                  setSelectedReason(null);
                  setRejectDialogVisible(true);
                }}
              >
                {t("adminReject")}
              </Button>
              <Button onPress={() => void review("approved")}>
                {t("adminApprove")}
              </Button>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <Dialog
        visible={rejectDialogVisible}
        title={t("adminRejectTitle")}
        message={t("adminRejectPrompt")}
        onClose={() => {
          setRejectDialogVisible(false);
          setSelectedReason(null);
        }}
      >
        <View style={styles.reasonList}>
          {rejectionReasons.map(({ value, key }) => {
            const selected = selectedReason === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setSelectedReason(value)}
                style={[
                  styles.reasonOption,
                  selected && { backgroundColor: theme.colors.primarySoft },
                ]}
              >
                <Text
                  style={{
                    color: selected ? theme.colors.primary : theme.colors.textLarge,
                    fontWeight: selected ? "700" : "500",
                  }}
                >
                  {t(key)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.dialogActions}>
          <Button
            variant="outline"
            onPress={() => {
              setRejectDialogVisible(false);
              setSelectedReason(null);
            }}
          >
            {t("adminCancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={!selectedReason}
            busy={busy}
            onPress={() => selectedReason && void review("rejected", selectedReason)}
          >
            {t("adminReject")}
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
  request: { gap: 14, paddingBottom: 24 },
  photo: { width: "100%", height: 380 },
  photoFailure: { minHeight: 180, alignItems: "flex-start", justifyContent: "center", gap: 14 },
  code: { fontSize: 28, fontWeight: "700", letterSpacing: 4, writingDirection: "ltr" },
  actions: { flexDirection: "row", justifyContent: "flex-start", gap: 12, paddingTop: 8 },
  reasonList: { gap: 4 },
  reasonOption: { minHeight: 48, justifyContent: "center", paddingHorizontal: 12 },
  dialogActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});

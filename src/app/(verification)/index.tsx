import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { ThemeToggleButton } from "../../components/ui/ThemeToggleButton";
import { friendlyError } from "../../lib/friendlyError";
import { supabase } from "../../lib/supabase";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useAuth } from "../../providers/AuthProvider";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

type VerificationRequest = { id: string; code: string };
type RejectionReason =
  | "photo_unclear"
  | "paper_text_wrong"
  | "gender_mismatch"
  | "other";

const rejectionReasonKeys: Record<RejectionReason, "verificationReasonPhotoUnclear" | "verificationReasonPaperTextWrong" | "verificationReasonGenderMismatch" | "verificationReasonOther"> = {
  photo_unclear: "verificationReasonPhotoUnclear",
  paper_text_wrong: "verificationReasonPaperTextWrong",
  gender_mismatch: "verificationReasonGenderMismatch",
  other: "verificationReasonOther",
};

function parseVerificationRequest(value: unknown): VerificationRequest | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || typeof row !== "object") return null;
  const { id, code } = row as { id?: unknown; code?: unknown };
  return typeof id === "string" && typeof code === "string" ? { id, code } : null;
}

function parseRejectionReason(value: unknown): RejectionReason {
  return value === "photo_unclear" ||
    value === "paper_text_wrong" ||
    value === "gender_mismatch" ||
    value === "other"
    ? value
    : "other";
}

async function fetchRejectionReason(): Promise<RejectionReason> {
  const { data, error } = await supabase.rpc(
    "get_my_latest_verification_rejection",
  );
  if (error) throw error;
  return parseRejectionReason(data);
}

export default function VerificationScreen() {
  const router = useRouter();
  const { t } = useLang();
  const { user } = useAuth();
  const { profile } = useAccountProfile();
  const { theme } = useTheme();
  const [request, setRequest] = useState<VerificationRequest | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState<RejectionReason | null>(null);
  const [reasonLoading, setReasonLoading] = useState(
    profile?.verification_status === "rejected",
  );
  const [reasonError, setReasonError] = useState(false);
  const [reasonReloadKey, setReasonReloadKey] = useState(0);

  useEffect(() => {
    if (profile?.verification_status !== "rejected") return;
    let active = true;
    void fetchRejectionReason()
      .then((reason) => {
        if (active) setRejectionReason(reason);
      })
      .catch(() => {
        if (active) setReasonError(true);
      })
      .finally(() => {
        if (active) setReasonLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.verification_status, reasonReloadKey]);

  const createRequest = async () => {
    if (requestBusy || !user?.id) return;
    setRequestBusy(true);
    setRequestError(null);
    try {
      const { data, error } = await supabase.rpc("create_verification_request");
      if (error) {
        if (/verification request limit reached/i.test(error.message)) {
          setRequestError(t("verificationRateLimit"));
          return;
        }
        throw error;
      }

      const nextRequest = parseVerificationRequest(data);
      if (!nextRequest) throw new Error(t("verificationRequestFailed"));
      setRequest(nextRequest);
    } catch (error) {
      setRequestError(friendlyError(error, t, "verificationRequestFailed"));
    } finally {
      setRequestBusy(false);
    }
  };

  const openCameraFlow = () => {
    if (!request) return;
    router.push(
      `/(verification)/capture?requestId=${encodeURIComponent(request.id)}` as Href,
    );
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <ThemeToggleButton />
          <Text variant="caption">{t("verificationEyebrow")}</Text>
          <Text variant="title">{t("verificationTitle")}</Text>
          <Text>{t("verificationInstructions")}</Text>

          {profile?.verification_status === "rejected" ? (
            <Card style={styles.reasonCard}>
              <Text variant="label">{t("verificationRejectedTitle")}</Text>
              {reasonLoading ? (
                <Text>{t("verificationLoading")}</Text>
              ) : reasonError ? (
                <View style={styles.stack}>
                  <Text>{t("verificationReasonLoadFailed")}</Text>
                  <Button
                    variant="outline"
                    onPress={() => {
                      setReasonLoading(true);
                      setReasonError(false);
                      setReasonReloadKey((key) => key + 1);
                    }}
                  >
                    {t("verificationTryAgain")}
                  </Button>
                </View>
              ) : (
                <Text>
                  {t(rejectionReasonKeys[rejectionReason ?? "other"])}
                </Text>
              )}
              {rejectionReason === "gender_mismatch" ? (
                <Button
                  variant="outline"
                  onPress={() =>
                    router.push(
                      "/(onboarding)/gender?returnTo=verification" as Href,
                    )
                  }
                >
                  {t("verificationChangeGender")}
                </Button>
              ) : null}
            </Card>
          ) : null}

          {request ? (
            <>
              <Text variant="label">{t("verificationCodeLabel")}</Text>
              <Card style={styles.codeCard}>
                <Text
                  style={[
                    styles.code,
                    { color: theme.colors.textLarge, fontFamily: theme.fonts.body },
                  ]}
                >
                  {request.code}
                </Text>
              </Card>
              <Button onPress={openCameraFlow}>
                {t("verificationContinueCamera")}
              </Button>
            </>
          ) : (
            <>
              {requestError ? (
                <Text style={{ color: theme.colors.danger }}>{requestError}</Text>
              ) : null}
              <Button
                onPress={() => void createRequest()}
                busy={requestBusy}
                disabled={
                  profile?.verification_status === "rejected" &&
                  (reasonLoading || reasonError)
                }
              >
                {requestBusy
                  ? t("verificationCreatingCode")
                  : t("verificationGetCode")}
              </Button>
            </>
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 16 },
  reasonCard: { gap: 12 },
  codeCard: { alignItems: "center", justifyContent: "center", minHeight: 92 },
  code: {
    fontSize: 42,
    lineHeight: 52,
    fontWeight: "700",
    letterSpacing: 8,
    textAlign: "center",
    writingDirection: "ltr",
  },
  stack: { gap: 10 },
});

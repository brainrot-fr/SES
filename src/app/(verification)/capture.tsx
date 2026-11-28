import { useEffect, useRef, useState } from "react";
import {
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { File } from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Screen } from "../../components/ui/Screen";
import { Text } from "../../components/ui/Text";
import { useToast } from "../../components/ui/Toast";
import { supabase } from "../../lib/supabase";
import { useAccountProfile } from "../../providers/AccountProfileProvider";
import { useAuth } from "../../providers/AuthProvider";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

const MAX_IMAGE_SIDE = 1280;

async function removeLocalFiles(uris: string[]) {
  const failed: string[] = [];
  for (const uri of new Set(uris)) {
    try {
      new File(uri).delete();
    } catch {
      failed.push(uri);
    }
  }
  return failed;
}

export default function VerificationCaptureScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ requestId?: string }>();
  const requestId = typeof params.requestId === "string" ? params.requestId : "";
  const { t } = useLang();
  const { showToast } = useToast();
  const { user, isAnonymous } = useAuth();
  const { retryProfileLoad } = useAccountProfile();
  const { theme } = useTheme();
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [cameraDenied, setCameraDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const localPhotoUris = useRef<string[]>([]);

  useEffect(
    () => () => {
      void removeLocalFiles(localPhotoUris.current);
    },
    [],
  );

  const capturePhoto = async () => {
    if (busy || uploaded) return;
    setFailure(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      setCameraDenied(permission.status !== "granted");
      setCanAskAgain(permission.canAskAgain);
      if (permission.status !== "granted") return;

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        exif: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (asset) {
        localPhotoUris.current = [...localPhotoUris.current, asset.uri];
      }
      if (!asset || asset.width < 1 || asset.height < 1) {
        setFailure(t("verificationPhotoProcessingFailed"));
        return;
      }

      const actions: ImageManipulator.Action[] =
        Math.max(asset.width, asset.height) > MAX_IMAGE_SIDE
          ? [
              {
                resize:
                  asset.width >= asset.height
                    ? { width: MAX_IMAGE_SIDE }
                    : { height: MAX_IMAGE_SIDE },
              },
            ]
          : [];
      let processed: ImageManipulator.ImageResult;
      try {
        processed = await ImageManipulator.manipulateAsync(
          asset.uri,
          actions,
          { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG },
        );
      } catch {
        setFailure(t("verificationPhotoProcessingFailed"));
        return;
      }
      if (
        processed.width > MAX_IMAGE_SIDE ||
        processed.height > MAX_IMAGE_SIDE
      ) {
        setFailure(t("verificationPhotoProcessingFailed"));
        const invalidUris = new Set([asset.uri, processed.uri]);
        const failedUris = await removeLocalFiles([...invalidUris]);
        localPhotoUris.current = [
          ...localPhotoUris.current.filter((uri) => !invalidUris.has(uri)),
          ...failedUris,
        ];
        return;
      }

      const previousFiles = localPhotoUris.current.filter(
        (uri) => uri !== asset.uri,
      );
      const failedPreviousFiles = await removeLocalFiles(previousFiles);
      localPhotoUris.current = [
        ...failedPreviousFiles,
        asset.uri,
        processed.uri,
      ];
      setPhotoUri(processed.uri);
      setCameraDenied(false);
    } catch {
      setFailure(t("verificationCameraFailed"));
    }
  };

  const deleteTemporaryPhoto = async () => {
    localPhotoUris.current = await removeLocalFiles(localPhotoUris.current);
    if (localPhotoUris.current.length > 0) {
      showToast(t("verificationTemporaryFileDeleteFailed"));
    }
  };

  const submitRequest = async () => {
    if (busy || !requestId) return;
    setBusy(true);
    setFailure(null);
    let submitted = false;
    try {
      const { error } = await supabase.rpc("submit_verification", {
        p_request_id: requestId,
      });
      if (error) throw error;
      submitted = true;
    } catch {
      setFailure(t("verificationSubmitFailed"));
    } finally {
      await deleteTemporaryPhoto();
      setBusy(false);
    }
    if (submitted) {
      retryProfileLoad();
      router.replace("/(verification)/waiting" as Href);
    }
  };

  const uploadAndSubmit = async () => {
    if (
      busy ||
      uploaded ||
      !photoUri ||
      !requestId ||
      !user?.id ||
      isAnonymous
    ) {
      return;
    }
    setBusy(true);
    setFailure(null);
    let uploadCompleted = false;
    let submitted = false;
    try {
      const contents = await new File(photoUri).arrayBuffer();
      const { error } = await supabase.storage
        .from("verification")
        .upload(`${user.id}/${requestId}.jpg`, contents, {
          contentType: "image/jpeg",
          upsert: false,
        });
      if (error) throw error;

      uploadCompleted = true;
      setUploaded(true);
      setPhotoUri(null);
      const { error: submitError } = await supabase.rpc("submit_verification", {
        p_request_id: requestId,
      });
      if (submitError) throw submitError;
      submitted = true;
    } catch {
      setFailure(
        uploadCompleted
          ? t("verificationSubmitFailed")
          : t("verificationUploadFailed"),
      );
    } finally {
      if (uploadCompleted) await deleteTemporaryPhoto();
      setBusy(false);
    }
    if (submitted) {
      retryProfileLoad();
      router.replace("/(verification)/waiting" as Href);
    }
  };

  const retakePhoto = async () => {
    if (busy) return;
    await capturePhoto();
  };

  const openSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      showToast(t("verificationOpenSettingsFailed"));
    }
  };

  const submit = uploaded ? submitRequest : uploadAndSubmit;

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Text variant="caption">{t("verificationEyebrow")}</Text>
          <Text variant="title">{t("verificationCaptureTitle")}</Text>
          <Text>{t("verificationCaptureInstructions")}</Text>
          {cameraDenied ? (
            <Text>{t("verificationPermissionDenied")}</Text>
          ) : null}
          {cameraDenied && !canAskAgain ? (
            <Button variant="outline" onPress={() => void openSettings()}>
              {t("verificationOpenSettings")}
            </Button>
          ) : null}

          {!requestId ? (
            <Text>{t("verificationRequestExpired")}</Text>
          ) : photoUri ? (
            <>
              <Image
                source={{ uri: photoUri }}
                resizeMode="contain"
                accessibilityLabel={t("verificationPhotoPreview")}
                style={styles.preview}
              />
              {failure ? (
                <Text style={{ color: theme.colors.danger }}>{failure}</Text>
              ) : null}
              <View style={styles.actions}>
                <Button variant="outline" onPress={() => void retakePhoto()} disabled={busy}>
                  {t("verificationRetake")}
                </Button>
                <Button onPress={() => void submit()} busy={busy}>
                  {busy ? t("verificationUploading") : t("verificationSubmit")}
                </Button>
              </View>
            </>
          ) : uploaded ? (
            <>
              <Text>{failure ?? t("verificationPhotoUploaded")}</Text>
              <Button onPress={() => void submitRequest()} busy={busy}>
                {busy ? t("verificationSubmitting") : t("verificationRetrySubmit")}
              </Button>
            </>
          ) : (
            <>
              {failure ? (
                <Text style={{ color: theme.colors.danger }}>{failure}</Text>
              ) : null}
              <Button onPress={() => void capturePhoto()} busy={busy}>
                {t("verificationTakePhoto")}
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
  preview: { width: "100%", height: 360, borderRadius: 16 },
  actions: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
});

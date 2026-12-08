import { useEffect, useRef, useState } from "react";
import { useAccountProfile } from "@/features/account/AccountProfileProvider";
import { useAuth } from "@/context/AuthContext";
import { useLang } from "@/context/LanguageContext";
import { Button } from "@/components/shadcn/button";
import { FieldError, FieldLabel } from "@/components/shadcn/field";
import { RadioGroup, RadioGroupItem } from "@/components/shadcn/radio-group";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/shadcn/alert-dialog";
import { SignOutButton, VerificationShell } from "@/features/verification/VerificationShell";
import {
  createVerificationRequest,
  fetchRejectionReason,
  isRateLimitError,
  preparePhoto,
  readDraft,
  rejectionReasonKeys,
  submitVerification,
  uploadVerificationPhoto,
  writeDraft,
} from "@/features/verification/verificationApi";
import { friendlyError } from "@/lib/supabaseClient.js";

function isMissingDraftError(error) {
  return /draft verification request not found|gender changed after the draft/i.test(
    String(error?.message || ""),
  );
}

export default function VerificationStart() {
  const { t } = useLang();
  const { user } = useAuth();
  const { profile, refreshProfile, saveGender } = useAccountProfile();
  const userId = user?.id ?? null;
  const rejected = profile?.verification_status === "rejected";

  const [request, setRequest] = useState(() => readDraft(userId));
  const [step, setStep] = useState("code");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState("");

  const [reason, setReason] = useState(null);
  const [reasonLoading, setReasonLoading] = useState(rejected);
  const [reasonError, setReasonError] = useState(false);
  const [reasonReloadKey, setReasonReloadKey] = useState(0);

  const [genderOpen, setGenderOpen] = useState(false);
  const [gender, setGender] = useState(profile?.onboarding_gender || "");
  const [genderBusy, setGenderBusy] = useState(false);
  const [genderError, setGenderError] = useState("");

  const [photo, setPhoto] = useState(null);
  const [uploaded, setUploaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const fileInputRef = useRef(null);
  const headingRef = useRef(null);

  useEffect(() => {
    if (!rejected) return undefined;
    let active = true;
    setReasonLoading(true);
    setReasonError(false);
    fetchRejectionReason()
      .then((nextReason) => {
        if (active) setReason(nextReason);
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
  }, [rejected, reasonReloadKey]);

  // Object URLs hold the photo in memory: release each one when it is replaced.
  useEffect(() => () => {
    if (photo?.url) URL.revokeObjectURL(photo.url);
  }, [photo]);

  // Move focus to the new heading when the step changes, not on first render.
  const focusedStepRef = useRef(step);
  useEffect(() => {
    if (focusedStepRef.current === step) return;
    focusedStepRef.current = step;
    headingRef.current?.focus();
  }, [step]);

  const resetDraft = () => {
    writeDraft(userId, null);
    setRequest(null);
    setPhoto(null);
    setUploaded(false);
    setStep("code");
  };

  const createRequest = async () => {
    if (requestBusy || !userId) return;
    setRequestBusy(true);
    setRequestError("");
    try {
      const nextRequest = await createVerificationRequest();
      writeDraft(userId, nextRequest);
      setRequest(nextRequest);
    } catch (error) {
      setRequestError(isRateLimitError(error)
        ? t("verificationRateLimit")
        : friendlyError(error, t, "verificationRequestFailed"));
    } finally {
      setRequestBusy(false);
    }
  };

  const openCamera = () => {
    if (busy || uploaded) return;
    setFailure("");
    fileInputRef.current?.click();
  };

  const handlePhotoChosen = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setFailure("");
    try {
      const blob = await preparePhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setFailure(t("verificationPhotoProcessingFailed"));
    } finally {
      setBusy(false);
    }
  };

  const finishSubmission = async () => {
    await submitVerification(request.id);
    writeDraft(userId, null);
    setPhoto(null);
    // The gate moves to the waiting screen once the profile says pending.
    await refreshProfile();
  };

  const submit = async () => {
    if (busy || !request || !userId) return;
    setBusy(true);
    setFailure("");
    let photoStored = uploaded;
    try {
      if (!photoStored) {
        if (!photo) return;
        await uploadVerificationPhoto(userId, request.id, photo.blob);
        photoStored = true;
        setUploaded(true);
      }
      await finishSubmission();
    } catch (error) {
      if (isMissingDraftError(error)) {
        resetDraft();
        setRequestError(t("verificationRequestFailed"));
      } else {
        setFailure(photoStored
          ? friendlyError(error, t, "verificationSubmitFailed")
          : friendlyError(error, t, "verificationUploadFailed"));
      }
    } finally {
      setBusy(false);
    }
  };

  const saveNewGender = async () => {
    if (!gender || gender === profile?.onboarding_gender) {
      setGenderOpen(false);
      return;
    }
    setGenderBusy(true);
    setGenderError("");
    try {
      await saveGender(gender);
      // A draft keeps the gender it was created with, so start over.
      resetDraft();
      setGenderOpen(false);
    } catch (error) {
      setGenderError(friendlyError(error, t, "accountSaveStepError"));
    } finally {
      setGenderBusy(false);
    }
  };

  const reasonBlocksRequest = rejected && (reasonLoading || reasonError);

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      capture="user"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(event) => void handlePhotoChosen(event)}
    />
  );

  if (step === "capture" && request) {
    const actions = photo || uploaded ? (
      <>
        {!uploaded && (
          <Button variant="onboardingOutline" type="button" disabled={busy} onClick={openCamera}>
            {t("verificationRetake")}
          </Button>
        )}
        <Button variant="onboarding" type="button" busy={busy} onClick={() => void submit()}>
          {busy
            ? t(uploaded ? "verificationSubmitting" : "verificationUploading")
            : t(uploaded ? "verificationRetrySubmit" : "verificationSubmit")}
        </Button>
      </>
    ) : (
      <Button variant="onboarding" type="button" busy={busy} onClick={openCamera}>
        {t("verificationTakePhoto")}
      </Button>
    );

    return (
      <VerificationShell titleId="verification-capture-title" actions={actions}>
        <h1 className="account-onboarding__title" id="verification-capture-title" ref={headingRef} tabIndex="-1">
          {t("verificationCaptureTitle")}
        </h1>
        <p className="account-onboarding__copy">{t("verificationCaptureInstructions")}</p>
        <p className="account-onboarding__label">{t("verificationCodeLabel")}</p>
        <p className="verification__code verification__code--compact" dir="ltr">{request.code}</p>
        {photo && (
          <img className="verification__preview" src={photo.url} alt={t("verificationPhotoPreview")} />
        )}
        {uploaded && !photo && (
          <p className="account-onboarding__copy">{t("verificationPhotoUploaded")}</p>
        )}
        <FieldError>{failure}</FieldError>
        {fileInput}
      </VerificationShell>
    );
  }

  return (
    <VerificationShell
      titleId="verification-title"
      actions={request ? (
        <Button variant="onboarding" type="button" onClick={() => setStep("capture")}>
          {t("verificationContinueCamera")}
        </Button>
      ) : (
        <Button
          variant="onboarding"
          type="button"
          busy={requestBusy}
          disabled={reasonBlocksRequest}
          onClick={() => void createRequest()}
        >
          {requestBusy ? t("verificationCreatingCode") : t("verificationGetCode")}
        </Button>
      )}
    >
      <h1 className="account-onboarding__title" id="verification-title" ref={headingRef} tabIndex="-1">
        {t("verificationTitle")}
      </h1>
      <p className="account-onboarding__copy">{t("verificationInstructions")}</p>

      {rejected && (
        <div className="verification__notice" role="status">
          <p className="account-onboarding__label">{t("verificationRejectedTitle")}</p>
          {reasonLoading ? (
            <p className="account-onboarding__copy">{t("verificationLoading")}</p>
          ) : reasonError ? (
            <>
              <p className="account-onboarding__copy">{t("verificationReasonLoadFailed")}</p>
              <Button
                type="button"
                variant="link"
                className="verification__text-action"
                onClick={() => setReasonReloadKey((key) => key + 1)}
              >
                {t("verificationTryAgain")}
              </Button>
            </>
          ) : (
            <p className="account-onboarding__copy">{t(rejectionReasonKeys[reason ?? "other"])}</p>
          )}
          {reason === "gender_mismatch" && (
            <Button
              type="button"
              variant="link"
              className="verification__text-action"
              onClick={() => {
                setGender(profile?.onboarding_gender || "");
                setGenderError("");
                setGenderOpen(true);
              }}
            >
              {t("verificationChangeGender")}
            </Button>
          )}
        </div>
      )}

      {request && (
        <>
          <p className="account-onboarding__label">{t("verificationCodeLabel")}</p>
          <p className="verification__code" dir="ltr">{request.code}</p>
        </>
      )}
      <FieldError>{requestError}</FieldError>
      <SignOutButton disabled={requestBusy} />

      <AlertDialog open={genderOpen} onOpenChange={(open) => !genderBusy && setGenderOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("accountGenderTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("accountGenderLockDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup value={gender} onValueChange={setGender} disabled={genderBusy} className="account-onboarding__choices">
            {[
              { value: "female", label: t("accountSister") },
              { value: "male", label: t("accountBrother") },
            ].map((choice) => (
              <FieldLabel
                className={`account-onboarding__choice${gender === choice.value ? " account-onboarding__choice--selected" : ""}`}
                htmlFor={`verification-gender-${choice.value}`}
                key={choice.value}
              >
                <RadioGroupItem id={`verification-gender-${choice.value}`} value={choice.value} />
                <span>{choice.label}</span>
              </FieldLabel>
            ))}
          </RadioGroup>
          <FieldError>{genderError}</FieldError>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={genderBusy}>{t("accountBack")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!gender || genderBusy}
              onClick={(event) => {
                event.preventDefault();
                void saveNewGender();
              }}
            >
              {genderBusy ? t("accountSaving") : t("accountContinue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </VerificationShell>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useLang } from "@/context/LanguageContext";
import { useAccountProfile } from "@/features/account/AccountProfileProvider";
import Page from "@/components/layout/Page";
import { Button } from "@/components/shadcn/button";
import { FieldError, FieldLabel } from "@/components/shadcn/field";
import { RadioGroup, RadioGroupItem } from "@/components/shadcn/radio-group";
import { Spinner } from "@/components/shadcn/spinner";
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
import { decideVerification, fetchNextVerification } from "@/features/admin/adminApi";
import { REJECTION_REASONS, rejectionReasonKeys } from "@/features/verification/verificationApi";
import { friendlyError } from "@/lib/supabaseClient.js";
import "@/features/account/accountOnboarding.css";
import "@/features/verification/verification.css";

export default function AdminReview() {
  const { adminGender } = useAccountProfile();
  if (!adminGender) return <Navigate to="/settings" replace />;
  return <AdminReviewQueue />;
}

function AdminReviewQueue() {
  const { t } = useLang();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [photoUnavailable, setPhotoUnavailable] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState("");
  const mountedRef = useRef(true);
  const autoRefreshedRequestId = useRef(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setFailure("");
    setRequest(null);
    setPhotoUnavailable(false);
    try {
      const nextRequest = await fetchNextVerification();
      if (mountedRef.current) setRequest(nextRequest);
    } catch (error) {
      if (mountedRef.current) setFailure(friendlyError(error, t, "adminQueueLoadFailed"));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    mountedRef.current = true;
    void loadQueue();
    return () => {
      // Drop the signed photo link as soon as the reviewer leaves.
      mountedRef.current = false;
    };
  }, [loadQueue]);

  const review = async (decision, rejectionReason) => {
    if (!request || busy) return;
    const requestId = request.id;
    setBusy(true);
    setFailure("");
    setRequest(null);
    setRejectOpen(false);
    setReason("");
    try {
      await decideVerification(requestId, decision, rejectionReason);
    } catch (error) {
      if (mountedRef.current) {
        setFailure(friendlyError(error, t, "adminDecisionFailed"));
        setBusy(false);
      }
      return;
    }
    if (!mountedRef.current) return;
    setBusy(false);
    await loadQueue();
  };

  // Signed photo links last two minutes: fetch a fresh one once before giving up.
  const handlePhotoError = () => {
    if (!request) return;
    if (autoRefreshedRequestId.current !== request.id) {
      autoRefreshedRequestId.current = request.id;
      void loadQueue();
      return;
    }
    setPhotoUnavailable(true);
  };

  return (
    <Page width="reading" as="section" className="admin-review" aria-labelledby="admin-review-title">
      <h1 className="account-onboarding__title" id="admin-review-title">{t("adminVerificationTitle")}</h1>

      {loading || busy ? (
        <div className="admin-review__status" role="status">
          <Spinner className="verification__spinner" aria-hidden="true" />
          <p className="m-0">{busy ? t("adminDecisionInProgress") : t("adminQueueLoading")}</p>
        </div>
      ) : failure ? (
        <div className="admin-review__status">
          <FieldError>{failure}</FieldError>
          <Button type="button" variant="outline" onClick={() => void loadQueue()}>
            {t("adminRetry")}
          </Button>
        </div>
      ) : !request ? (
        <div className="admin-review__status">
          <p className="m-0">{t("adminQueueEmpty")}</p>
          <Button type="button" variant="outline" onClick={() => void loadQueue()}>
            {t("adminRetry")}
          </Button>
        </div>
      ) : (
        <>
          {photoUnavailable ? (
            <div className="admin-review__status">
              <FieldError>{t("adminPhotoUnavailable")}</FieldError>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  autoRefreshedRequestId.current = null;
                  void loadQueue();
                }}
              >
                {t("adminRefreshPhoto")}
              </Button>
            </div>
          ) : (
            <img
              className="verification__preview"
              src={request.photoUrl}
              alt={t("adminVerificationPhoto")}
              referrerPolicy="no-referrer"
              draggable="false"
              onError={handlePhotoError}
            />
          )}
          <div>
            <p className="account-onboarding__label">{t("adminMemberName")}</p>
            <p className="account-onboarding__copy">{request.displayName || t("adminUnknownMember")}</p>
          </div>
          <div>
            <p className="account-onboarding__label">{t("adminExpectedCode")}</p>
            <p className="verification__code verification__code--compact" dir="ltr">{request.code}</p>
          </div>
          <div className="admin-review__actions">
            <Button type="button" variant="destructive-outline" onClick={() => {
              setReason("");
              setRejectOpen(true);
            }}>
              {t("adminReject")}
            </Button>
            <Button type="button" onClick={() => void review("approved")}>
              {t("adminApprove")}
            </Button>
          </div>
        </>
      )}

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("adminRejectTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("adminRejectPrompt")}</AlertDialogDescription>
          </AlertDialogHeader>
          <RadioGroup value={reason} onValueChange={setReason} className="account-onboarding__choices">
            {REJECTION_REASONS.map((value) => (
              <FieldLabel
                key={value}
                htmlFor={`admin-reject-${value}`}
                className={`account-onboarding__choice${reason === value ? " account-onboarding__choice--selected" : ""}`}
              >
                <RadioGroupItem id={`admin-reject-${value}`} value={value} />
                <span>{t(rejectionReasonKeys[value])}</span>
              </FieldLabel>
            ))}
          </RadioGroup>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("adminCancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={!reason}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                if (reason) void review("rejected", reason);
              }}
            >
              {t("adminReject")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}

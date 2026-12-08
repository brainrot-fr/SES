import { useCallback, useEffect, useState } from "react";
import { useAccountProfile } from "@/features/account/AccountProfileProvider";
import { useAuth } from "@/context/AuthContext";
import { useLang } from "@/context/LanguageContext";
import { Button } from "@/components/shadcn/button";
import { FieldError } from "@/components/shadcn/field";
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
import VerificationStart from "@/features/verification/VerificationStart";
import { SignOutButton, VerificationShell } from "@/features/verification/VerificationShell";
import { friendlyError } from "@/lib/supabaseClient.js";

const STATUS_POLL_MS = 30_000;

/**
 * Keeps members who have finished onboarding out of the app until an admin
 * of their gender approves their verification photo. The database enforces
 * the same rule for social data, so this gate is the UX, not the security.
 */
export default function VerificationGate({ children }) {
  const { profile } = useAccountProfile();

  switch (profile?.verification_status) {
    case "approved":
      return children;
    case "pending":
      return <VerificationWaiting />;
    case "banned":
      return <VerificationBanned />;
    default:
      return <VerificationStart />;
  }
}

function VerificationWaiting() {
  const { t } = useLang();
  const { refreshProfile } = useAccountProfile();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const check = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) {
      setChecking(true);
      setError("");
    }
    try {
      await refreshProfile();
    } catch (refreshError) {
      if (!quiet) setError(friendlyError(refreshError, t, "errorGeneric"));
    } finally {
      if (!quiet) setChecking(false);
    }
  }, [refreshProfile, t]);

  useEffect(() => {
    const poll = () => {
      if (document.visibilityState === "visible") void check({ quiet: true });
    };
    const interval = window.setInterval(poll, STATUS_POLL_MS);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [check]);

  return (
    <VerificationShell
      titleId="verification-waiting-title"
      actions={(
        <Button variant="onboarding" type="button" busy={checking} onClick={() => void check()}>
          {t("verificationCheckStatus")}
        </Button>
      )}
    >
      <Spinner className="verification__spinner" aria-hidden="true" />
      <h1 className="account-onboarding__title" id="verification-waiting-title">
        {t("verificationWaitingTitle")}
      </h1>
      <p className="account-onboarding__copy" role="status">{t("verificationWaitingCopy")}</p>
      <p className="account-onboarding__helper">{t("verificationWaitingNoTimeline")}</p>
      <FieldError>{error}</FieldError>
      <SignOutButton disabled={checking} />
    </VerificationShell>
  );
}

function VerificationBanned() {
  const { t } = useLang();
  const { deleteAccount } = useAuth();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleDelete = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteAccount();
      setDialogOpen(false);
    } catch (deleteError) {
      setError(friendlyError(deleteError, t, "verificationDeleteFailed"));
      setDialogOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <VerificationShell titleId="verification-banned-title">
      <h1 className="account-onboarding__title" id="verification-banned-title">
        {t("verificationBannedTitle")}
      </h1>
      <p className="account-onboarding__copy">{t("verificationBannedCopy")}</p>
      <FieldError>{error}</FieldError>
      <SignOutButton disabled={busy} />
      <Button
        type="button"
        variant="link"
        className="verification__text-action verification__text-action--danger"
        disabled={busy}
        onClick={() => setDialogOpen(true)}
      >
        {t("verificationDeleteAccount")}
      </Button>
      <AlertDialog open={dialogOpen} onOpenChange={(open) => !busy && setDialogOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("verificationDeleteConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("verificationDeleteConfirmCopy")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("settingsDeleteCancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {t("verificationDeleteAccount")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </VerificationShell>
  );
}

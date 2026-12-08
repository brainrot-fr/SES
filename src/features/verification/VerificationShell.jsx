import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { useLang } from "@/context/LanguageContext";
import EntryBrand from "@/components/layout/EntryBrand";
import { Button } from "@/components/shadcn/button";
import { FieldError } from "@/components/shadcn/field";
import { friendlyError } from "@/lib/supabaseClient.js";
import "@/features/account/accountOnboarding.css";
import "@/features/verification/verification.css";

export function VerificationShell({ titleId, children, actions }) {
  return (
    <main className="account-onboarding verification no-bottom-nav">
      <EntryBrand />
      <section className="account-onboarding__form" aria-labelledby={titleId}>
        <div className="account-onboarding__step">{children}</div>
      </section>
      {actions && <div className="account-onboarding__actions">{actions}</div>}
    </main>
  );
}

export function SignOutButton({ disabled }) {
  const { t } = useLang();
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSignOut = async () => {
    setBusy(true);
    setError("");
    try {
      await signOut();
    } catch (signOutError) {
      setError(friendlyError(signOutError, t, "verificationSignOutFailed"));
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="link"
        className="verification__text-action"
        busy={busy}
        disabled={disabled}
        onClick={() => void handleSignOut()}
      >
        {t("verificationSignOut")}
      </Button>
      <FieldError>{error}</FieldError>
    </>
  );
}

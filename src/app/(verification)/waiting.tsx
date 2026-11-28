import { SectionPlaceholder } from "../../components/ui/SectionPlaceholder";
import { useLang } from "../../providers/LanguageProvider";

export default function VerificationWaitingScreen() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("verificationWaitingTitle")} description={t("verificationWaitingCopy")} />;
}

import { SectionPlaceholder } from "../../components/ui/SectionPlaceholder";
import { useLang } from "../../providers/LanguageProvider";

export default function VerificationBannedScreen() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("verificationBannedTitle")} description={t("verificationBannedCopy")} />;
}

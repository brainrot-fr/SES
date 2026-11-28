import { SectionPlaceholder } from "../../components/ui/SectionPlaceholder";
import { useLang } from "../../providers/LanguageProvider";

export default function VerificationScreen() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("verificationTitle")} description={t("verificationIntro")} />;
}

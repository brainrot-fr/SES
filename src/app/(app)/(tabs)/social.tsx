import { SectionPlaceholder } from "../../../components/ui/SectionPlaceholder";
import { useLang } from "../../../providers/LanguageProvider";

export default function SocialTab() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("titleSocial")} description={t("socialViewLabel")} />;
}

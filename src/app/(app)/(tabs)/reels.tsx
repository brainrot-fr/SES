import { SectionPlaceholder } from "../../../components/ui/SectionPlaceholder";
import { useLang } from "../../../providers/LanguageProvider";

export default function ReelsTab() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("navReels")} description={t("reelsIntro")} />;
}

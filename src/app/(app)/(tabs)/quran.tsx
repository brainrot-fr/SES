import { SectionPlaceholder } from "../../../components/ui/SectionPlaceholder";
import { useLang } from "../../../providers/LanguageProvider";

export default function QuranTab() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("titleQuran")} description={t("quranIntro")} />;
}

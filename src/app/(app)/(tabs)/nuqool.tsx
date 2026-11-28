import { SectionPlaceholder } from "../../../components/ui/SectionPlaceholder";
import { useLang } from "../../../providers/LanguageProvider";

export default function NuqoolTab() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("titleNuqool")} description={t("dashboardNuqoolDesc")} />;
}

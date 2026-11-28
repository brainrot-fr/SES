import { SectionPlaceholder } from "../../../components/ui/SectionPlaceholder";
import { useLang } from "../../../providers/LanguageProvider";

export default function HomeTab() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("titleDashboard")} description={t("dashboardSubtitle")} />;
}

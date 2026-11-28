import { SectionPlaceholder } from "../../components/ui/SectionPlaceholder";
import { useLang } from "../../providers/LanguageProvider";

export default function AdminScreen() {
  const { t } = useLang();
  return <SectionPlaceholder title={t("adminTitle")} description={t("adminPlaceholder")} />;
}

import { Button } from "./Button";
import { useToast } from "./Toast";
import { friendlyError } from "../../lib/friendlyError";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export function ThemeToggleButton() {
  const { t } = useLang();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const onPress = async () => {
    try {
      await toggleTheme();
    } catch (error) {
      showToast(friendlyError(error, t));
    }
  };

  return (
    <Button
      variant="ghost"
      onPress={() => void onPress()}
      accessibilityLabel={t("themeToggle")}
    >
      {theme.scheme === "dark" ? t("toLightMode") : t("toDarkMode")}
    </Button>
  );
}

import { Tabs } from "expo-router";
import { useLang } from "../../../providers/LanguageProvider";
import { useTheme } from "../../../theme/ThemeProvider";

export default function AppTabsLayout() {
  const { t } = useLang();
  const { theme } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: {
          height: theme.layout.bottomNavHeight,
          paddingTop: 8,
          paddingBottom: 8,
          backgroundColor: theme.colors.surface1,
          borderTopColor: theme.colors.hairline,
        },
        tabBarLabelStyle: { fontSize: theme.fontSizes.xs },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t("navDashboard") }} />
      <Tabs.Screen name="quran" options={{ title: t("navQuran") }} />
      <Tabs.Screen name="nuqool" options={{ title: t("navNuqool") }} />
      <Tabs.Screen name="reels" options={{ title: t("navReels") }} />
      <Tabs.Screen name="social" options={{ title: t("navSocial") }} />
    </Tabs>
  );
}

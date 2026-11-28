import { useCallback } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import { Screen } from "../ui/Screen";
import { Text } from "../ui/Text";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export type AdminSection = "verification" | "reports";

export function AdminShell({
  activeSection,
  children,
}: React.PropsWithChildren<{ activeSection: AdminSection }>) {
  const router = useRouter();
  const { t } = useLang();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const navigate = useCallback(
    (section: AdminSection) => {
      router.replace(
        (section === "verification" ? "/(admin)" : "/(admin)/reports") as Href,
      );
    },
    [router],
  );

  return (
    <Screen>
      <View style={[styles.layout, wide && styles.wideLayout]}>
        <View
          style={[
            styles.navigation,
            wide && styles.wideNavigation,
            wide && { borderRightColor: theme.colors.hairline },
          ]}
        >
          <Text variant="title">{t("adminTitle")}</Text>
          <View style={[styles.links, wide && styles.wideLinks]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: activeSection === "verification" }}
              onPress={() => navigate("verification")}
              style={[
                styles.link,
                activeSection === "verification" && {
                  borderBottomColor: theme.colors.primary,
                  backgroundColor: wide ? theme.colors.primarySoft : "transparent",
                },
              ]}
            >
              <Text
                style={{
                  color:
                    activeSection === "verification"
                      ? theme.colors.primary
                      : theme.colors.textLarge,
                  fontWeight: activeSection === "verification" ? "700" : "500",
                }}
              >
                {t("adminVerificationTab")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: activeSection === "reports" }}
              onPress={() => navigate("reports")}
              style={[
                styles.link,
                activeSection === "reports" && {
                  borderBottomColor: theme.colors.primary,
                  backgroundColor: wide ? theme.colors.primarySoft : "transparent",
                },
              ]}
            >
              <Text
                style={{
                  color:
                    activeSection === "reports"
                      ? theme.colors.primary
                      : theme.colors.textLarge,
                  fontWeight: activeSection === "reports" ? "700" : "500",
                }}
              >
                {t("adminReportsTab")}
              </Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.content}>{children}</View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  wideLayout: { flexDirection: "row", gap: 32, paddingHorizontal: 32 },
  navigation: { gap: 12, paddingBottom: 16 },
  wideNavigation: {
    width: 240,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingRight: 20,
  },
  links: { flexDirection: "row", gap: 8 },
  wideLinks: { flexDirection: "column", gap: 4 },
  link: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  content: { flex: 1, minWidth: 0 },
});

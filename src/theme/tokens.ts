export type ThemePalette = {
  bg: string;
  background: string;
  foreground: string;
  textLarge: string;
  textSmall: string;
  muted: string;
  ayahGlow: string;
  surface0: string;
  surface1: string;
  surface2: string;
  surface3: string;
  primary: string;
  primary2: string;
  primarySoft: string;
  primaryActionBackground: string;
  primaryForeground: string;
  accent: string;
  accentSoft: string;
  onPrimary: string;
  hairline: string;
  ring: string;
  danger: string;
  onDanger: string;
  success: string;
  onSuccess: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  panel: string;
  panel2: string;
  border: string;
  shadow: string;
};

export type Theme = {
  scheme: "light" | "dark";
  colors: ThemePalette;
  fonts: {
    body: string;
    display: string;
    pageTitle: string;
    hero: string;
    arabic: string;
    nastaliq: string;
  };
  fontSizes: Record<"xs" | "sm" | "base" | "lg" | "xl" | "2xl" | "3xl", number>;
  lineHeights: Record<"tight" | "normal" | "relaxed", number>;
  spacing: Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, number>;
  radii: { sm: number; md: number; lg: number; pill: number };
  shadows: {
    sm: { color: string; opacity: number; offsetY: number; radius: number; elevation: number };
    md: { color: string; opacity: number; offsetY: number; radius: number; elevation: number };
    lg: { color: string; opacity: number; offsetY: number; radius: number; elevation: number };
  };
  motion: {
    fast: number;
    base: number;
    slow: number;
    navCollapseDelay: number;
    easeStandard: readonly [number, number, number, number];
  };
  layout: {
    sidebarWidth: number;
    contentWidth: number;
    headerHeight: number;
    bottomNavHeight: number;
  };
  gradients: {
    band: readonly [string, string];
    ambient: readonly [string, string, string];
    reader: readonly [string, string];
  };
};

const shared = {
  fonts: {
    body: "Manrope",
    display: "Manrope",
    pageTitle: "Manrope",
    hero: "Space Grotesk",
    arabic: "QPCHafs",
    nastaliq: "IndopakNastaliq",
  },
  fontSizes: { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, "2xl": 24, "3xl": 30 },
  lineHeights: { tight: 1.25, normal: 1.5, relaxed: 1.65 },
  spacing: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 },
  radii: { sm: 10, md: 16, lg: 24, pill: 999 },
  motion: {
    fast: 120,
    base: 180,
    slow: 260,
    navCollapseDelay: 90,
    easeStandard: [0.2, 0, 0, 1] as const,
  },
  layout: {
    sidebarWidth: 84,
    contentWidth: 1200,
    headerHeight: 58,
    bottomNavHeight: 88,
  },
} as const;

const lightColors: ThemePalette = {
  bg: "#F7F4E9",
  background: "#F7F4E9",
  foreground: "#182B2C",
  textLarge: "#182B2C",
  textSmall: "#344748",
  muted: "#607273",
  ayahGlow: "#E5EBDC",
  surface0: "#F7F4E9",
  surface1: "#FFFEFC",
  surface2: "#EEEBD9",
  surface3: "#E4E0CE",
  primary: "#17665F",
  primary2: "#248579",
  primarySoft: "#E2EEE4",
  primaryActionBackground: "#17665F",
  primaryForeground: "#FFFFFF",
  accent: "#B47A32",
  accentSoft: "#F6EBD9",
  onPrimary: "#FFFFFF",
  hairline: "rgba(54, 61, 45, 0.16)",
  ring: "rgba(23, 102, 95, 0.30)",
  danger: "#CF222E",
  onDanger: "#FFFFFF",
  success: "#1A7F37",
  onSuccess: "#FFFFFF",
  warning: "#B45309",
  warningSoft: "#FEF3E2",
  info: "#17665F",
  infoSoft: "#E2EEE4",
  panel: "#FFFEFC",
  panel2: "#EEEBD9",
  border: "rgba(54, 61, 45, 0.16)",
  shadow: "rgba(20, 20, 20, 0.08)",
};

const darkColors: ThemePalette = {
  bg: "#111B1A",
  background: "#111B1A",
  foreground: "#F0F6F2",
  textLarge: "#F0F6F2",
  textSmall: "#CAD8D1",
  muted: "#A8BBB2",
  ayahGlow: "#203B35",
  surface0: "#111B1A",
  surface1: "#1C2C29",
  surface2: "#243834",
  surface3: "#2B403C",
  primary: "#79C5AE",
  primary2: "#95D9C3",
  primarySoft: "#203D35",
  primaryActionBackground: "#203D35",
  primaryForeground: "#F0F6F2",
  accent: "#E2B873",
  accentSoft: "#403624",
  onPrimary: "#112723",
  hairline: "rgba(228, 245, 236, 0.14)",
  ring: "rgba(121, 197, 174, 0.36)",
  danger: "#FF7B72",
  onDanger: "#2B0806",
  success: "#3FB950",
  onSuccess: "#06210E",
  warning: "#D97706",
  warningSoft: "#3A2A10",
  info: "#79C5AE",
  infoSoft: "#203D35",
  panel: "#1C2C29",
  panel2: "#243834",
  border: "rgba(228, 245, 236, 0.14)",
  shadow: "rgba(0, 0, 0, 0.35)",
};

export const lightTheme: Theme = {
  ...shared,
  scheme: "light",
  colors: lightColors,
  shadows: {
    sm: { color: "rgba(52, 48, 31, 1)", opacity: 0.05, offsetY: 1, radius: 3, elevation: 1 },
    md: { color: "rgba(52, 48, 31, 1)", opacity: 0.08, offsetY: 6, radius: 18, elevation: 4 },
    lg: { color: "rgba(52, 48, 31, 1)", opacity: 0.14, offsetY: 18, radius: 48, elevation: 8 },
  },
  gradients: {
    band: ["rgba(229, 235, 220, 0.58)", "transparent"],
    ambient: ["rgba(229, 235, 220, 0.42)", "rgba(226, 238, 228, 0.36)", "transparent"],
    reader: ["rgba(226, 238, 228, 0.60)", "transparent"],
  },
};

export const darkTheme: Theme = {
  ...shared,
  scheme: "dark",
  colors: darkColors,
  shadows: {
    sm: { color: "rgba(0, 0, 0, 1)", opacity: 0.24, offsetY: 1, radius: 3, elevation: 2 },
    md: { color: "rgba(0, 0, 0, 1)", opacity: 0.28, offsetY: 8, radius: 22, elevation: 5 },
    lg: { color: "rgba(0, 0, 0, 1)", opacity: 0.42, offsetY: 20, radius: 52, elevation: 9 },
  },
  gradients: {
    band: ["rgba(32, 59, 53, 0.58)", "transparent"],
    ambient: ["rgba(32, 59, 53, 0.42)", "rgba(32, 61, 53, 0.36)", "transparent"],
    reader: ["rgba(32, 61, 53, 0.60)", "transparent"],
  },
};

export type ThemeMode = "system" | "light" | "dark";

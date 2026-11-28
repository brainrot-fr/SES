import { Text as NativeText, StyleSheet, type TextProps } from "react-native";
import { useLang } from "../../providers/LanguageProvider";
import { useTheme } from "../../theme/ThemeProvider";

export type TextVariant = "body" | "title" | "caption" | "label";

type Props = TextProps & {
  variant?: TextVariant;
};

export function Text({ variant = "body", style, ...props }: Props) {
  const { theme } = useTheme();
  const { lang } = useLang();
  const fontSize = variant === "title"
    ? theme.fontSizes["2xl"]
    : variant === "caption"
      ? theme.fontSizes.sm
      : variant === "label"
        ? theme.fontSizes.base
        : theme.fontSizes.base;

  return (
    <NativeText
      {...props}
      style={[
        styles.text,
        {
          color: variant === "caption" ? theme.colors.muted : theme.colors.textLarge,
          fontFamily: lang === "ur" ? theme.fonts.nastaliq : theme.fonts.body,
          fontSize,
          lineHeight: Math.ceil(fontSize * (variant === "title" ? theme.lineHeights.tight : theme.lineHeights.normal)),
          writingDirection: lang === "ur" ? "rtl" : "ltr",
          textAlign: lang === "ur" ? "right" : "left",
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  text: { includeFontPadding: false },
});

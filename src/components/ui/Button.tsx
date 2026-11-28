import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { Text } from "./Text";

export type ButtonVariant = "default" | "outline" | "destructive" | "ghost";

type ButtonProps = Omit<PressableProps, "style" | "children"> & {
  children: string;
  variant?: ButtonVariant;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  children,
  variant = "default",
  busy = false,
  disabled,
  style,
  ...props
}: ButtonProps) {
  const { theme } = useTheme();
  const colors = {
    default: {
      background: theme.colors.primaryActionBackground,
      foreground: theme.colors.primaryForeground,
      border: theme.colors.primaryActionBackground,
    },
    outline: { background: "transparent", foreground: theme.colors.primary, border: theme.colors.hairline },
    destructive: { background: theme.colors.danger, foreground: theme.colors.onDanger, border: theme.colors.danger },
    ghost: { background: "transparent", foreground: theme.colors.primary, border: "transparent" },
  }[variant];

  return (
    <Pressable
      {...props}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.background,
          borderColor: colors.border,
          opacity: disabled ? 0.55 : pressed ? 0.78 : 1,
        },
        style,
      ]}
    >
      {busy && (
        <ActivityIndicator
          color={colors.foreground}
          size="small"
          style={styles.spinner}
        />
      )}
      <View>
        <Text style={{ color: colors.foreground, fontWeight: "600", textAlign: "center" }}>
          {children}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  spinner: { marginEnd: 8 },
});

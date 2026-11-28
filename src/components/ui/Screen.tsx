import { SafeAreaView, type SafeAreaViewProps } from "react-native-safe-area-context";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";

type ScreenProps = Omit<SafeAreaViewProps, "style"> & {
  style?: StyleProp<ViewStyle>;
};

export function Screen({ children, style, ...props }: ScreenProps) {
  const { theme } = useTheme();
  return (
    <SafeAreaView
      {...props}
      style={[styles.screen, { backgroundColor: theme.colors.background }, style]}
    >
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});

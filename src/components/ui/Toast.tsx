import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { Text } from "./Text";

type ToastMessage = { id: number; message: string };
type ToastContextValue = { showToast: (message: string) => void };
const ToastContext = createContext<ToastContextValue | null>(null);

export function Toast({ message }: { message: string }) {
  const { theme } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      style={[styles.toast, { backgroundColor: theme.colors.textLarge }]}
    >
      <Text style={{ color: theme.colors.background }}>{message}</Text>
    </View>
  );
}

export function ToastProvider({ children }: React.PropsWithChildren) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const showToast = useCallback((message: string) => {
    setToast({ id: Date.now(), message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const value = useMemo(() => ({ showToast }), [showToast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <View key={toast.id} pointerEvents="none" style={styles.toastPosition}><Toast message={toast.message} /></View> : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider.");
  return context;
}

const styles = StyleSheet.create({
  toastPosition: { position: "absolute", bottom: 28, left: 16, right: 16 },
  toast: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: "center",
  },
});

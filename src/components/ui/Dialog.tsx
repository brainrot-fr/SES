import { Modal, Pressable, StyleSheet, View, type ModalProps, type ViewStyle } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { Text } from "./Text";
import { Button, type ButtonVariant } from "./Button";

type DialogProps = Omit<ModalProps, "children" | "transparent" | "animationType"> & {
  title: string;
  message?: string;
  children?: React.ReactNode;
  onClose: () => void;
};

export function Dialog({ title, message, children, onClose, ...props }: DialogProps) {
  const { theme } = useTheme();
  return (
    <Modal
      {...props}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <Pressable
          accessible={false}
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            styles.dialog,
            { backgroundColor: theme.colors.surface1, borderColor: theme.colors.hairline },
          ]}
        >
          <Text variant="title">{title}</Text>
          {message ? <Text>{message}</Text> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

type ConfirmDialogProps = Omit<DialogProps, "children"> & {
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  confirmVariant?: ButtonVariant;
  busy?: boolean;
  actionsStyle?: ViewStyle;
};

export function ConfirmDialog({
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
  confirmVariant = "default",
  busy = false,
  actionsStyle,
  ...props
}: ConfirmDialogProps) {
  return (
    <Dialog {...props} onClose={onClose}>
      <View style={[styles.actions, actionsStyle]}>
        <Button variant="outline" onPress={onClose} disabled={busy}>{cancelLabel}</Button>
        <Button variant={confirmVariant} onPress={onConfirm} busy={busy}>{confirmLabel}</Button>
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.48)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    gap: 16,
    borderWidth: 1,
    borderRadius: 24,
    padding: 20,
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 8 },
});

import { ScrollView, StyleSheet } from "react-native";
import { Card } from "./Card";
import { Screen } from "./Screen";
import { Text } from "./Text";
import { ThemeToggleButton } from "./ThemeToggleButton";

export function SectionPlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <ThemeToggleButton />
          <Text variant="title">{title}</Text>
          <Text>{description}</Text>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { gap: 12 },
});

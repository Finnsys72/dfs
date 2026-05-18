import React from "react";
import { View, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRoute } from "@react-navigation/native";
import { useHeaderHeight } from "@react-navigation/elements";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

export default function CalculatorPlaceholderScreen() {
  const route = useRoute<any>();
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const label = route.params?.label ?? "Calculator";

  return (
    <ThemedView style={[styles.container, { paddingTop: headerHeight + Spacing.xl }]}>
      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={[styles.iconCircle, { backgroundColor: `${theme.primary}1A` }]}>
          <Feather name="tool" size={28} color={theme.primary} />
        </View>
        <ThemedText style={styles.title}>{label}</ThemedText>
        <ThemedText style={[styles.body, { color: theme.textSecondary }]}>
          This calculator is being set up. Share the code for this calculator and it will appear here.
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, justifyContent: "center" },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 18, fontWeight: "700", textAlign: "center" },
  body: { fontSize: 14, textAlign: "center", lineHeight: 20 },
});

import React from "react";
import { View, StyleSheet, Pressable, ScrollView } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";

type FeatherName = React.ComponentProps<typeof Feather>["name"];

type Tool = {
  key: "ReportsStack" | "CalculatorsStack";
  label: string;
  description: string;
  icon: FeatherName;
  color: string;
};

const tools: Tool[] = [
  {
    key: "ReportsStack",
    label: "Reports",
    description: "Portfolio X-Ray, SIP/STP, Capital Gain Tax and more",
    icon: "file-text",
    color: "#0A4D68",
  },
  {
    key: "CalculatorsStack",
    label: "Calculators",
    description: "Crorepati, SIP, SWP, Retirement, EMI and more",
    icon: "percent",
    color: "#00A878",
  },
];

export default function ToolsMenuScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: headerHeight + Spacing.xl,
            paddingBottom: tabBarHeight + Spacing.xl,
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        <View style={styles.cardGrid}>
          {tools.map((tool) => (
            <Pressable
              key={tool.key}
              testID={`button-tool-${tool.key}`}
              onPress={() => navigation.navigate(tool.key)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: theme.cardBackground,
                  borderColor: theme.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: `${tool.color}1A` }]}>
                <Feather name={tool.icon} size={26} color={tool.color} />
              </View>
              <ThemedText style={styles.cardTitle}>{tool.label}</ThemedText>
              <ThemedText style={[styles.cardDesc, { color: theme.textSecondary }]}>
                {tool.description}
              </ThemedText>
              <View style={styles.cardArrow}>
                <Feather name="arrow-right" size={18} color={tool.color} />
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16 },
  cardGrid: { gap: 12 },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    minHeight: 130,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  cardTitle: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  cardDesc: { fontSize: 13, lineHeight: 18 },
  cardArrow: {
    position: "absolute",
    top: 16,
    right: 16,
  },
});

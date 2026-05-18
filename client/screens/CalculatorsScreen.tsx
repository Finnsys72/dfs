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

type CalcItem = { id: string; label: string; icon: FeatherName; color: string };

const sipCalculators: CalcItem[] = [
  { id: "become-crorepati", label: "Crorepati Plan", icon: "trending-up", color: "#F0B90B" },
  { id: "sip-stepup", label: "SIP Illustration", icon: "trending-up", color: "#3b82f6" },
  { id: "swp-calculator", label: "SWP Calculator", icon: "arrow-down-circle", color: "#ef4444" },
];

const planningCalculators: CalcItem[] = [
  { id: "retirement-planning", label: "Retirement Planning Calculator", icon: "briefcase", color: "#ec4899" },
  { id: "loan-emi", label: "Loan EMI Calculator", icon: "credit-card", color: "#f59e0b" },
  { id: "nps-pension", label: "NPS Pension Calculator", icon: "shield", color: "#6366f1" },
];

const valueCalculators: CalcItem[] = [
  { id: "compounding", label: "Compounding Calculator", icon: "percent", color: "#06b6d4" },
  { id: "spending-less", label: "Spending Less Calculator", icon: "dollar-sign", color: "#84cc16" },
  { id: "human-life-value", label: "Human Life Value Calculator", icon: "heart", color: "#ef4444" },
  { id: "lumpsum-target", label: "Lumpsum Target Calculator", icon: "target", color: "#14b8a6" },
  { id: "networth", label: "Networth Calculator", icon: "award", color: "#a855f7" },
];

export default function CalculatorsScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const routeMap: Record<string, string> = {
    "become-crorepati": "BecomeCrorepati",
    "sip-stepup": "SIPStepUp",
    "swp-calculator": "SWP",
    "retirement-planning": "RetirementPlanning",
    "loan-emi": "LoanEMI",
    "nps-pension": "NPSPension",
  };

  const handleNavigate = (id: string, label: string) => {
    const route = routeMap[id];
    if (route) {
      navigation.navigate(route);
    } else {
      navigation.navigate("CalculatorPlaceholder", { id, label });
    }
  };

  const renderCategory = (title: string, items: CalcItem[]) => (
    <View style={styles.categoryBlock}>
      <ThemedText style={styles.categoryTitle}>{title}</ThemedText>
      <View style={styles.itemList}>
        {items.map((calc) => (
          <Pressable
            key={calc.id}
            testID={`button-calc-${calc.id}`}
            onPress={() => handleNavigate(calc.id, calc.label)}
            style={({ pressed }) => [
              styles.itemRow,
              {
                backgroundColor: theme.cardBackground,
                borderColor: theme.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={[styles.iconBox, { backgroundColor: `${calc.color}1A` }]}>
              <Feather name={calc.icon} size={20} color={calc.color} />
            </View>
            <ThemedText style={styles.itemLabel}>{calc.label}</ThemedText>
            <Feather name="chevron-right" size={20} color={theme.textSecondary} />
          </Pressable>
        ))}
      </View>
    </View>
  );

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
        {renderCategory("SIP & Savings", sipCalculators)}
        {renderCategory("Planning & Loans", planningCalculators)}
        {renderCategory("Value & Goals", valueCalculators)}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16 },
  categoryBlock: { marginBottom: 20 },
  categoryTitle: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#64748B",
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  itemList: { gap: 8 },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  itemLabel: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
});

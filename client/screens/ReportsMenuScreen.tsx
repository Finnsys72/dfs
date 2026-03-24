import React from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import type { ReportsStackParamList } from "@/navigation/ReportsStackNavigator";

type NavigationProp = NativeStackNavigationProp<ReportsStackParamList>;

interface MenuItem {
  id: string;
  title: string;
  icon: keyof typeof Feather.glyphMap;
  screen: keyof ReportsStackParamList;
  description: string;
  color: string;
}

const menuItems: MenuItem[] = [
  {
    id: "goalTracker",
    title: "Goal Tracker",
    icon: "target",
    screen: "GoalTracker" as any,
    description: "Track progress towards your goals",
    color: "#E5A525",
  },
  {
    id: "sipReport",
    title: "SIP Report",
    icon: "repeat",
    screen: "SIPReport",
    description: "Systematic Investment Plan details",
    color: "#4CAF50",
  },
  {
    id: "stpReport",
    title: "STP Report",
    icon: "shuffle",
    screen: "STPReport",
    description: "Systematic Transfer Plan details",
    color: "#1976D2",
  },
  {
    id: "swpLedger",
    title: "SWP Ledger",
    icon: "download",
    screen: "SWPLedger",
    description: "Systematic Withdrawal Plan ledger",
    color: "#E65100",
  },
  {
    id: "assetwise",
    title: "Assetwise Performance",
    icon: "pie-chart",
    screen: "AssetwisePerformance",
    description: "View performance by asset class",
    color: "#0A4D68",
  },
  {
    id: "p2p",
    title: "Point to Point Returns",
    icon: "trending-up",
    screen: "PointToPointReturns",
    description: "Calculate returns between dates",
    color: "#00C896",
  },
  {
    id: "redeemed",
    title: "What I Redeemed?",
    icon: "arrow-down-circle",
    screen: "WhatIRedeemed",
    description: "View redemption history",
    color: "#E67E22",
  },
  {
    id: "aging",
    title: "Unit Aging Report",
    icon: "clock",
    screen: "UnitAgingReport",
    description: "View unit holding periods",
    color: "#9B59B6",
  },
  {
    id: "fyLedgers",
    title: "FY Ledgers",
    icon: "book",
    screen: "FYLedgers",
    description: "Financial year wise ledgers",
    color: "#3498DB",
  },
  {
    id: "capitalGain",
    title: "Capital Gain Tax Reports",
    icon: "file-text",
    screen: "CapitalGainTaxReports",
    description: "Tax reports for capital gains",
    color: "#E74C3C",
  },
  {
    id: "xray",
    title: "Portfolio X-Ray",
    icon: "pie-chart",
    screen: "PortfolioXRay",
    description: "Portfolio health score & analysis",
    color: "#1ABC9C",
  },
];

export default function ReportsMenuScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const handleMenuPress = (screen: keyof ReportsStackParamList | string) => {
    if (screen === "GoalTracker") {
      (navigation as any).navigate("Targets");
      return;
    }
    navigation.navigate(screen as any);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.contentContainer,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.menuList}>
        {menuItems.map((item) => (
          <Pressable
            key={item.id}
            style={({ pressed }) => [
              styles.menuRow,
              pressed && styles.menuRowPressed,
            ]}
            onPress={() => handleMenuPress(item.screen)}
          >
            <View style={[styles.iconContainer, { backgroundColor: item.color + "15" }]}>
              <Feather name={item.icon} size={22} color={item.color} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.menuTitle}>{item.title}</Text>
              <Text style={styles.menuDescription}>{item.description}</Text>
            </View>
            <Feather name="chevron-right" size={20} color={Colors.textLight} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  contentContainer: {
    paddingHorizontal: Spacing.md,
  },
  menuList: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.md,
    gap: Spacing.sm,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
  },
  menuRowPressed: {
    opacity: 0.7,
    backgroundColor: Colors.backgroundSecondary,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  textContainer: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 2,
  },
  menuDescription: {
    fontSize: 12,
    color: Colors.textLight,
  },
});

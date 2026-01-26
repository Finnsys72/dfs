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
}

const menuItems: MenuItem[] = [
  {
    id: "assetwise",
    title: "Assetwise Performance",
    icon: "pie-chart",
    screen: "AssetwisePerformance",
    description: "View performance by asset class",
  },
  {
    id: "p2p",
    title: "Point to Point Returns",
    icon: "trending-up",
    screen: "PointToPointReturns",
    description: "Calculate returns between dates",
  },
  {
    id: "redeemed",
    title: "What I Redeemed?",
    icon: "arrow-down-circle",
    screen: "WhatIRedeemed",
    description: "View redemption history",
  },
  {
    id: "aging",
    title: "Unit Aging Report",
    icon: "clock",
    screen: "UnitAgingReport",
    description: "View unit holding periods",
  },
  {
    id: "fyLedgers",
    title: "FY Ledgers",
    icon: "book",
    screen: "FYLedgers",
    description: "Financial year wise ledgers",
  },
  {
    id: "capitalGain",
    title: "Capital Gain Tax Reports",
    icon: "file-text",
    screen: "CapitalGainTaxReports",
    description: "Tax reports for capital gains",
  },
];

export default function ReportsMenuScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const handleMenuPress = (screen: keyof ReportsStackParamList) => {
    navigation.navigate(screen);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.contentContainer,
        {
          paddingTop: headerHeight + Spacing.md,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.menuGrid}>
        {menuItems.map((item) => (
          <Pressable
            key={item.id}
            style={({ pressed }) => [
              styles.menuCard,
              pressed && styles.menuCardPressed,
            ]}
            onPress={() => handleMenuPress(item.screen)}
          >
            <View style={styles.iconContainer}>
              <Feather name={item.icon} size={24} color={Colors.primary} />
            </View>
            <Text style={styles.menuTitle}>{item.title}</Text>
            <Text style={styles.menuDescription}>{item.description}</Text>
            <View style={styles.arrowContainer}>
              <Feather name="chevron-right" size={20} color={Colors.textLight} />
            </View>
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
  menuGrid: {
    gap: Spacing.md,
  },
  menuCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    position: "relative",
  },
  menuCardPressed: {
    opacity: 0.7,
    backgroundColor: Colors.backgroundSecondary,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  menuTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 4,
  },
  menuDescription: {
    fontSize: 13,
    color: Colors.textLight,
    paddingRight: 24,
  },
  arrowContainer: {
    position: "absolute",
    right: Spacing.md,
    top: "50%",
    marginTop: -10,
  },
});

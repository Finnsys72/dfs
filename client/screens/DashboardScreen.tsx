import { View, ScrollView, StyleSheet, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useState, useCallback } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1500);
  }, []);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.xl,
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={theme.primary}
        />
      }
    >
      <View style={[styles.heroCard, { backgroundColor: theme.cardBackground }]}>
        <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
          Total Portfolio Value
        </ThemedText>
        <ThemedText style={[styles.heroValue, { color: theme.text }]}>
          --
        </ThemedText>
        <View style={styles.changeRow}>
          <Feather name="trending-up" size={16} color={theme.success} />
          <ThemedText style={[styles.changeText, { color: theme.success }]}>
            -- (--%)
          </ThemedText>
          <ThemedText style={[styles.changeLabel, { color: theme.textSecondary }]}>
            Today
          </ThemedText>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Holdings
          </ThemedText>
          <ThemedText style={[styles.statValue, { color: theme.text }]}>--</ThemedText>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Gains
          </ThemedText>
          <ThemedText style={[styles.statValue, { color: theme.success }]}>--</ThemedText>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Returns
          </ThemedText>
          <ThemedText style={[styles.statValue, { color: theme.success }]}>--%</ThemedText>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            CAGR
          </ThemedText>
          <ThemedText style={[styles.statValue, { color: theme.text }]}>--%</ThemedText>
        </View>
      </View>

      <View style={[styles.emptyState, { backgroundColor: theme.cardBackground }]}>
        <Feather name="pie-chart" size={48} color={theme.textTertiary} />
        <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
          Connect your portfolio
        </ThemedText>
        <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
          Sign in to view your portfolio analytics and performance metrics.
        </ThemedText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  heroCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  heroLabel: {
    ...Typography.small,
  },
  heroValue: {
    ...Typography.hero,
  },
  changeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  changeText: {
    ...Typography.body,
    fontWeight: "600",
  },
  changeLabel: {
    ...Typography.small,
    marginLeft: Spacing.xs,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  statCard: {
    flex: 1,
    minWidth: "45%",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
  },
  statLabel: {
    ...Typography.caption,
  },
  statValue: {
    ...Typography.h3,
    fontWeight: "700",
  },
  emptyState: {
    padding: Spacing["3xl"],
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    gap: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
});

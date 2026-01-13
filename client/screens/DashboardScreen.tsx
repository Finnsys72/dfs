import { View, ScrollView, StyleSheet, RefreshControl, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";

type Holding = {
  inv_id?: number;
  inv_name?: string;
  schemename?: string;
  currval?: string;
  purcost?: string;
  pl?: string;
  abs?: string;
  cagr?: string;
  xirr?: string;
  balunits?: number;
  currnav?: string;
  folio?: string;
  assettype?: string;
  schemetype?: string;
};

type PortfolioResponse = {
  success: boolean;
  holdings?: Holding[];
  message?: string;
};

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatCurrency(value: number): string {
  const prefix = value < 0 ? '-' : '';
  const absValue = Math.abs(value);
  
  if (absValue >= 10000000) {
    return `${prefix}${(absValue / 10000000).toFixed(2)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}${(absValue / 100000).toFixed(2)} L`;
  } else if (absValue >= 1000) {
    return `${prefix}${(absValue / 1000).toFixed(2)} K`;
  }
  return `${prefix}${absValue.toFixed(2)}`;
}

function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user } = useAuth();

  const { data, isLoading, isError, refetch, isRefetching } = useQuery<PortfolioResponse>({
    queryKey: ['/api/portfolio', user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      console.log("Fetching portfolio:", url.toString());
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch portfolio");
      }
      const result = await response.json();
      console.log("Portfolio response:", JSON.stringify(result).substring(0, 500));
      return result;
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 60000,
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const holdings = data?.holdings || [];
  
  const totalValue = holdings.reduce((sum, h) => sum + parseNumber(h.currval), 0);
  const totalInvested = holdings.reduce((sum, h) => sum + parseNumber(h.purcost), 0);
  const totalGain = holdings.reduce((sum, h) => sum + parseNumber(h.pl), 0);
  const overallReturn = totalInvested > 0 ? ((totalGain / totalInvested) * 100) : 0;
  
  const validXirr = holdings.filter(h => parseNumber(h.xirr) !== 0);
  const avgXirr = validXirr.length > 0 
    ? validXirr.reduce((sum, h) => sum + parseNumber(h.xirr), 0) / validXirr.length 
    : 0;
  const holdingsCount = holdings.length;

  const isPositive = totalGain >= 0;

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
          refreshing={isRefetching}
          onRefresh={onRefresh}
          tintColor={theme.primary}
        />
      }
    >
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading portfolio...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load portfolio
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Pull down to refresh and try again.
          </ThemedText>
        </View>
      ) : holdings.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground }]}>
          <Feather name="pie-chart" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No holdings found
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Start investing to build your portfolio.
          </ThemedText>
        </View>
      ) : (
        <>
          <View style={[styles.heroCard, { backgroundColor: theme.cardBackground }]}>
            <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
              Total Portfolio Value
            </ThemedText>
            <ThemedText style={[styles.heroValue, { color: theme.text }]}>
              {formatCurrency(totalValue)}
            </ThemedText>
            <View style={styles.changeRow}>
              <Feather 
                name={isPositive ? "trending-up" : "trending-down"} 
                size={16} 
                color={isPositive ? theme.success : theme.danger} 
              />
              <ThemedText style={[styles.changeText, { color: isPositive ? theme.success : theme.danger }]}>
                {formatCurrency(totalGain)} ({formatPercent(overallReturn)})
              </ThemedText>
              <ThemedText style={[styles.changeLabel, { color: theme.textSecondary }]}>
                Total Gain
              </ThemedText>
            </View>
          </View>

          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Holdings
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: theme.text }]}>
                {holdingsCount}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Gains
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: isPositive ? theme.success : theme.danger }]}>
                {formatCurrency(totalGain)}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Returns
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: isPositive ? theme.success : theme.danger }]}>
                {formatPercent(overallReturn)}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                XIRR
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: avgXirr >= 0 ? theme.success : theme.danger }]}>
                {formatPercent(avgXirr)}
              </ThemedText>
            </View>
          </View>

          <View style={[styles.investedCard, { backgroundColor: theme.cardBackground }]}>
            <ThemedText style={[styles.investedLabel, { color: theme.textSecondary }]}>
              Total Invested
            </ThemedText>
            <ThemedText style={[styles.investedValue, { color: theme.text }]}>
              {formatCurrency(totalInvested)}
            </ThemedText>
          </View>
        </>
      )}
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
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
  investedCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  investedLabel: {
    ...Typography.body,
  },
  investedValue: {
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

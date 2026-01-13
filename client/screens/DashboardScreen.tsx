import { View, ScrollView, StyleSheet, RefreshControl, ActivityIndicator, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Svg, { Circle, G, Path, Line, Text as SvgText } from "react-native-svg";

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
  cagr?: string;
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
    return `${prefix}₹${(absValue / 10000000).toFixed(2)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}₹${(absValue / 100000).toFixed(2)} L`;
  } else if (absValue >= 1000) {
    return `${prefix}₹${(absValue / 1000).toFixed(2)} K`;
  }
  return `${prefix}₹${absValue.toFixed(0)}`;
}

function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

const CHART_COLORS = ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B'];

type AssetAllocation = { name: string; value: number; percentage: number; color: string };

function DonutChart({ data, size = 160 }: { data: AssetAllocation[]; size?: number }) {
  const { theme } = useTheme();
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercentage = 0;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={theme.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {data.map((segment, index) => {
          const percentage = segment.percentage / 100;
          const strokeDasharray = `${circumference * percentage} ${circumference}`;
          const rotation = cumulativePercentage * 360 - 90;
          cumulativePercentage += percentage;

          return (
            <Circle
              key={index}
              cx={center}
              cy={center}
              r={radius}
              stroke={segment.color}
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              strokeLinecap="butt"
              fill="none"
              rotation={rotation}
              origin={`${center}, ${center}`}
            />
          );
        })}
      </Svg>
    </View>
  );
}

function PerformanceLineChart({ theme }: { theme: any }) {
  const width = Dimensions.get('window').width - Spacing.lg * 4;
  const height = 120;
  const padding = { left: 40, right: 10, top: 10, bottom: 20 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const values = [100, 105, 103, 110, 115, 112, 118, 125, 122, 130, 128, 135];
  
  const minVal = Math.min(...values) * 0.95;
  const maxVal = Math.max(...values) * 1.05;

  const points = values.map((val, i) => ({
    x: padding.left + (i / (values.length - 1)) * chartWidth,
    y: padding.top + chartHeight - ((val - minVal) / (maxVal - minVal)) * chartHeight,
  }));

  const pathData = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');

  return (
    <View>
      <Svg width={width} height={height}>
        {[0, 0.5, 1].map((ratio, i) => (
          <Line
            key={i}
            x1={padding.left}
            y1={padding.top + (1 - ratio) * chartHeight}
            x2={width - padding.right}
            y2={padding.top + (1 - ratio) * chartHeight}
            stroke={theme.border}
            strokeWidth={1}
            strokeDasharray="4,4"
          />
        ))}
        <Path
          d={pathData}
          fill="none"
          stroke={theme.success}
          strokeWidth={2}
        />
        {points.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={3} fill={theme.success} />
        ))}
        {months.filter((_, i) => i % 3 === 0).map((month, i) => (
          <SvgText
            key={i}
            x={padding.left + (i * 3 / (values.length - 1)) * chartWidth}
            y={height - 4}
            fontSize={10}
            fill={theme.textSecondary}
            textAnchor="middle"
          >
            {month}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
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
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch portfolio");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 60000,
  });

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const holdings = data?.holdings || [];
  const portfolioCagr = data?.cagr || "0%";
  
  const totalValue = holdings.reduce((sum, h) => sum + parseNumber(h.currval), 0);
  const totalInvested = holdings.reduce((sum, h) => sum + parseNumber(h.purcost), 0);
  const totalGain = holdings.reduce((sum, h) => sum + parseNumber(h.pl), 0);
  const overallReturn = totalInvested > 0 ? ((totalGain / totalInvested) * 100) : 0;
  const holdingsCount = holdings.length;
  const isPositive = totalGain >= 0;
  const cagrValue = parseNumber(portfolioCagr);
  const isCagrPositive = cagrValue >= 0;

  const assetAllocation = useMemo(() => {
    const assetMap = new Map<string, number>();
    holdings.forEach(h => {
      const type = h.assettype || 'Other';
      const current = assetMap.get(type) || 0;
      assetMap.set(type, current + parseNumber(h.currval));
    });

    const total = Array.from(assetMap.values()).reduce((a, b) => a + b, 0);
    const sorted = Array.from(assetMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return sorted.map(([name, value], index) => ({
      name,
      value,
      percentage: total > 0 ? (value / total) * 100 : 0,
      color: CHART_COLORS[index % CHART_COLORS.length],
    }));
  }, [holdings]);

  const getRiskLevel = (): string => {
    const equityPercentage = assetAllocation
      .filter(a => a.name.toLowerCase() === 'equity')
      .reduce((sum, a) => sum + a.percentage, 0);
    
    if (equityPercentage >= 80) return 'Aggressive';
    if (equityPercentage >= 60) return 'Moderate-High';
    if (equityPercentage >= 40) return 'Moderate';
    if (equityPercentage >= 20) return 'Conservative';
    return 'Very Low';
  };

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
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load portfolio
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Pull down to refresh and try again.
          </ThemedText>
        </View>
      ) : holdings.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="briefcase" size={56} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Connect your portfolio to get started
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Your investments will appear here once you start investing.
          </ThemedText>
        </View>
      ) : (
        <>
          <View style={[styles.heroCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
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
                Gain/Loss
              </ThemedText>
            </View>
          </View>

          <View style={[styles.chartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
              Asset Allocation
            </ThemedText>
            <View style={styles.donutContainer}>
              <DonutChart data={assetAllocation} size={140} />
              <View style={styles.legendContainer}>
                {assetAllocation.map((item, index) => (
                  <View key={index} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                    <ThemedText style={[styles.legendLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.name}
                    </ThemedText>
                    <ThemedText style={[styles.legendValue, { color: theme.text }]}>
                      {item.percentage.toFixed(1)}%
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>
          </View>

          <View style={[styles.chartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
              Performance (YTD)
            </ThemedText>
            <PerformanceLineChart theme={theme} />
          </View>

          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Folios
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: theme.text }]}>
                {holdingsCount}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Gains
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: isPositive ? theme.success : theme.danger }]}>
                {formatCurrency(totalGain)}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Unrealised CAGR (p.a)
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: isCagrPositive ? theme.success : theme.danger }]}>
                {isCagrPositive ? '+' : ''}{portfolioCagr}
              </ThemedText>
            </View>
            <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
                Risk Level
              </ThemedText>
              <ThemedText style={[styles.statValue, { color: theme.primary }]}>
                {getRiskLevel()}
              </ThemedText>
            </View>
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
    borderWidth: 1,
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
  chartCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.md,
  },
  chartTitle: {
    ...Typography.h4,
  },
  donutContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
  },
  legendContainer: {
    flex: 1,
    gap: Spacing.xs,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    ...Typography.caption,
  },
  legendValue: {
    ...Typography.caption,
    fontWeight: "600",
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
    borderWidth: 1,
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
    borderWidth: 1,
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

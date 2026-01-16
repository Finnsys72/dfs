import React, { useState, useMemo } from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Dimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useRoute } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import Svg, { Path, Circle, Line, Text as SvgText } from "react-native-svg";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type ChartPeriod = "1M" | "3M" | "6M" | "1Y" | "3Y" | "5Y" | "YTD" | "ALL";
type ChartCategory = "short_term" | "long_term" | "ytd" | "all";

const CHART_CATEGORIES: { id: ChartCategory; label: string }[] = [
  { id: "short_term", label: "Short Term" },
  { id: "long_term", label: "Long Term" },
  { id: "ytd", label: "YTD" },
  { id: "all", label: "All" },
];

const PERIODS_BY_CATEGORY: Record<ChartCategory, ChartPeriod[]> = {
  short_term: ["1M", "3M", "6M", "1Y"],
  long_term: ["1Y", "3Y", "5Y"],
  ytd: ["YTD"],
  all: ["ALL"],
};

interface SchemeData {
  schmId: string;
  amcName: string;
  schemeName: string;
  assetType: string;
  schemeType: string;
  riskName: string;
  nav: string;
  navDate: string;
  mappingCode: string;
  inceptionDate: string | null;
  schemeAge: number | null;
  navHistory: { date: string; nav: string }[];
  navChange1D: number | null;
  navChangePercent1D: number | null;
}

function toTitleCase(str: string): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(" ")
    .map(word => {
      const uppercaseWords = [
        "SBI", "DSP", "HDFC", "ICICI", "UTI", "LIC", "IDFC", "HSBC", "PPFAS", 
        "ITI", "NJ", "JM", "BOI", "NPS", "PGIM", "ABSL", "IIFL", "SIP", "NAV", 
        "NFO", "ETF", "FOF", "ELSS", "MF", "AMC", "ESG", "PSU", "IT", "US", "FMP"
      ];
      if (uppercaseWords.includes(word.toUpperCase())) {
        return word.toUpperCase();
      }
      const smallWords = ["of", "the", "and", "in", "for", "on", "at", "to", "a", "an"];
      if (smallWords.includes(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ")
    .replace(/^./, c => c.toUpperCase());
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "-";
  const [day, month, year] = dateStr.split("-");
  return `${day}/${month}/${year}`;
}

function getRiskColor(riskName: string, theme: any): string {
  const risk = riskName?.toLowerCase() || "";
  if (risk.includes("low")) return theme.success;
  if (risk.includes("moderate")) return theme.warning;
  if (risk.includes("high") || risk.includes("very high")) return theme.danger;
  return theme.textSecondary;
}

export default function SchemeDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const route = useRoute<any>();
  const { schmId } = route.params || {};

  const [selectedCategory, setSelectedCategory] = useState<ChartCategory>("short_term");
  const [selectedPeriod, setSelectedPeriod] = useState<ChartPeriod>("1M");

  const { data, isLoading, isError } = useQuery<{ success: boolean; data: SchemeData }>({
    queryKey: ["/api/screener/scheme-details", schmId],
    queryFn: async () => {
      const url = new URL("/api/screener/scheme-details", getApiUrl());
      url.searchParams.set("schmId", schmId);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch scheme details");
      return response.json();
    },
    enabled: !!schmId,
  });

  const scheme = data?.data;

  const chartData = useMemo(() => {
    if (!scheme?.navHistory || scheme.navHistory.length === 0) return null;

    const navHistory = scheme.navHistory;
    const parseDate = (dateStr: string) => {
      const [day, month, year] = dateStr.split("-").map(Number);
      return new Date(year, month - 1, day);
    };

    const today = new Date();
    let startDate = new Date(today);
    let periodLabel = selectedPeriod;

    if (selectedCategory === "ytd") {
      startDate = new Date(today.getFullYear(), 0, 1);
      periodLabel = "YTD";
    } else if (selectedCategory === "all") {
      const oldestEntry = navHistory[navHistory.length - 1];
      startDate = parseDate(oldestEntry.date);
      periodLabel = "ALL";
    } else {
      switch (selectedPeriod) {
        case "1M": startDate.setMonth(startDate.getMonth() - 1); break;
        case "3M": startDate.setMonth(startDate.getMonth() - 3); break;
        case "6M": startDate.setMonth(startDate.getMonth() - 6); break;
        case "1Y": startDate.setFullYear(startDate.getFullYear() - 1); break;
        case "3Y": startDate.setFullYear(startDate.getFullYear() - 3); break;
        case "5Y": startDate.setFullYear(startDate.getFullYear() - 5); break;
      }
    }

    const filteredData = navHistory
      .map(entry => ({ date: parseDate(entry.date), nav: parseFloat(entry.nav) }))
      .filter(entry => entry.date >= startDate)
      .reverse();

    if (filteredData.length < 2) return null;

    const startNav = filteredData[0].nav;
    const endNav = filteredData[filteredData.length - 1].nav;
    const diffDays = (filteredData[filteredData.length - 1].date.getTime() - filteredData[0].date.getTime()) / (1000 * 60 * 60 * 24);
    const years = diffDays / 365;

    let returnValue: number;
    let isCAGR = false;

    if (years >= 1) {
      returnValue = (Math.pow(endNav / startNav, 1 / years) - 1) * 100;
      isCAGR = true;
    } else {
      returnValue = ((endNav - startNav) / startNav) * 100;
    }

    return {
      data: filteredData,
      returnValue: Math.round(returnValue * 100) / 100,
      isCAGR,
      startNav,
      endNav,
      periodLabel,
    };
  }, [scheme?.navHistory, selectedCategory, selectedPeriod]);

  const handleCategoryChange = (category: ChartCategory) => {
    setSelectedCategory(category);
    const periods = PERIODS_BY_CATEGORY[category];
    setSelectedPeriod(periods[0]);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading scheme details...
          </ThemedText>
        </View>
      </View>
    );
  }

  if (isError || !scheme) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <View style={[styles.errorCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.errorText, { color: theme.text }]}>
            Unable to load scheme details
          </ThemedText>
        </View>
      </View>
    );
  }

  const screenWidth = Dimensions.get("window").width - Spacing.lg * 2 - Spacing.lg * 2;
  const chartHeight = 180;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: headerHeight + Spacing.sm, paddingBottom: insets.bottom + Spacing.xl },
      ]}
    >
      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.schemeName, { color: theme.text }]}>
          {toTitleCase(scheme.schemeName)}
        </ThemedText>
        
        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Inception Date
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              {formatDate(scheme.inceptionDate)} {scheme.schemeAge ? `(Age: ${scheme.schemeAge.toFixed(1)} Yrs)` : ""}
            </ThemedText>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Asset Type - Sub Asset
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              {scheme.assetType || "-"} - {scheme.schemeType || "-"}
            </ThemedText>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Risk Degree
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: getRiskColor(scheme.riskName, theme) }]}>
              {scheme.riskName || "-"}
            </ThemedText>
          </View>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              1 Day NAV Change
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: (scheme.navChangePercent1D || 0) >= 0 ? theme.success : theme.danger }]}>
              {scheme.navChange1D !== null ? `${scheme.navChange1D >= 0 ? "+" : ""}${scheme.navChange1D.toFixed(4)}` : "-"} ({scheme.navChangePercent1D !== null ? `${scheme.navChangePercent1D >= 0 ? "+" : ""}${scheme.navChangePercent1D.toFixed(2)}%` : "-"})
            </ThemedText>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <View style={styles.bottomInfoRow}>
          <View style={styles.bottomInfoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Plan Type
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              Regular
            </ThemedText>
          </View>
          <View style={styles.bottomInfoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Exp Ratio
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              -
            </ThemedText>
          </View>
          <View style={styles.bottomInfoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Current NAV
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              {scheme.nav ? `₹${parseFloat(scheme.nav).toFixed(4)}` : "-"}
            </ThemedText>
          </View>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
          Returns Performance
        </ThemedText>
        
        <View style={styles.categoryTabs}>
          {CHART_CATEGORIES.map(cat => (
            <Pressable
              key={cat.id}
              style={[
                styles.categoryTab,
                selectedCategory === cat.id && { backgroundColor: theme.primary },
              ]}
              onPress={() => handleCategoryChange(cat.id)}
            >
              <ThemedText
                style={[
                  styles.categoryTabText,
                  { color: selectedCategory === cat.id ? "#fff" : theme.textSecondary },
                ]}
              >
                {cat.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        {PERIODS_BY_CATEGORY[selectedCategory].length > 1 && (
          <View style={styles.periodTabs}>
            {PERIODS_BY_CATEGORY[selectedCategory].map(period => (
              <Pressable
                key={period}
                style={[
                  styles.periodTab,
                  { borderColor: selectedPeriod === period ? theme.primary : theme.border },
                  selectedPeriod === period && { backgroundColor: theme.primary + "15" },
                ]}
                onPress={() => setSelectedPeriod(period)}
              >
                <ThemedText
                  style={[
                    styles.periodTabText,
                    { color: selectedPeriod === period ? theme.primary : theme.textSecondary },
                  ]}
                >
                  {period}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        )}

        {chartData ? (
          <>
            <View style={styles.returnDisplay}>
              <ThemedText style={[styles.returnLabel, { color: theme.textSecondary }]}>
                {chartData.isCAGR ? "CAGR" : "Absolute"} Return ({chartData.periodLabel})
              </ThemedText>
              <ThemedText
                style={[
                  styles.returnValue,
                  { color: chartData.returnValue >= 0 ? theme.success : theme.danger },
                ]}
              >
                {chartData.returnValue >= 0 ? "+" : ""}{chartData.returnValue.toFixed(2)}%{chartData.isCAGR ? " p.a." : ""}
              </ThemedText>
            </View>

            <View style={styles.chartContainer}>
              <NAVChart
                data={chartData.data}
                width={screenWidth}
                height={chartHeight}
                theme={theme}
              />
            </View>
          </>
        ) : (
          <View style={styles.noChartData}>
            <Feather name="bar-chart-2" size={48} color={theme.textTertiary} />
            <ThemedText style={[styles.noChartText, { color: theme.textSecondary }]}>
              Not enough data for this period
            </ThemedText>
          </View>
        )}

        <View style={[styles.dataSourceRow, { borderTopColor: theme.border }]}>
          <ThemedText style={[styles.dataSourceText, { color: theme.textTertiary }]}>
            Data Source: AMFIINDIA.com (All NAVs of Regular Plan)
          </ThemedText>
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
          What If Calculator
        </ThemedText>
        
        <View style={styles.calculatorPlaceholder}>
          <Feather name="percent" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.placeholderText, { color: theme.textSecondary }]}>
            Coming Soon
          </ThemedText>
          <ThemedText style={[styles.placeholderSubtext, { color: theme.textTertiary }]}>
            SIP, Lumpsum, SIP + Lumpsum, SWP calculators
          </ThemedText>
        </View>
      </View>
    </ScrollView>
  );
}

function NAVChart({ data, width, height, theme }: { data: { date: Date; nav: number }[]; width: number; height: number; theme: any }) {
  if (data.length < 2) return null;

  const padding = { top: 20, right: 10, bottom: 30, left: 50 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const minNav = Math.min(...data.map(d => d.nav));
  const maxNav = Math.max(...data.map(d => d.nav));
  const navRange = maxNav - minNav || 1;

  const xScale = (i: number) => padding.left + (i / (data.length - 1)) * chartWidth;
  const yScale = (nav: number) => padding.top + chartHeight - ((nav - minNav) / navRange) * chartHeight;

  const pathD = data
    .map((d, i) => `${i === 0 ? "M" : "L"} ${xScale(i)} ${yScale(d.nav)}`)
    .join(" ");

  const isPositive = data[data.length - 1].nav >= data[0].nav;
  const lineColor = isPositive ? theme.success : theme.danger;

  const yLabels = [minNav, (minNav + maxNav) / 2, maxNav].map(v => v.toFixed(2));

  return (
    <Svg width={width} height={height}>
      {[0, 0.5, 1].map((ratio, i) => (
        <Line
          key={i}
          x1={padding.left}
          y1={padding.top + chartHeight * (1 - ratio)}
          x2={width - padding.right}
          y2={padding.top + chartHeight * (1 - ratio)}
          stroke={theme.border}
          strokeWidth={1}
          strokeDasharray="4,4"
        />
      ))}

      {yLabels.map((label, i) => (
        <SvgText
          key={i}
          x={padding.left - 5}
          y={padding.top + chartHeight * (1 - i * 0.5) + 4}
          fill={theme.textSecondary}
          fontSize={10}
          textAnchor="end"
        >
          {label}
        </SvgText>
      ))}

      <Path d={pathD} stroke={lineColor} strokeWidth={2} fill="none" />

      <Circle cx={xScale(0)} cy={yScale(data[0].nav)} r={4} fill={lineColor} />
      <Circle cx={xScale(data.length - 1)} cy={yScale(data[data.length - 1].nav)} r={4} fill={lineColor} />

      <SvgText
        x={padding.left}
        y={height - 5}
        fill={theme.textSecondary}
        fontSize={10}
      >
        {data[0].date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })}
      </SvgText>
      <SvgText
        x={width - padding.right}
        y={height - 5}
        fill={theme.textSecondary}
        fontSize={10}
        textAnchor="end"
      >
        {data[data.length - 1].date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" })}
      </SvgText>
    </Svg>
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
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
  },
  errorCard: {
    margin: Spacing.lg,
    padding: Spacing["3xl"],
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
    gap: Spacing.md,
  },
  errorText: {
    ...Typography.h3,
    textAlign: "center",
  },
  card: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  schemeName: {
    ...Typography.h3,
    fontWeight: "700",
    marginBottom: Spacing.md,
  },
  infoRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
    gap: Spacing.lg,
  },
  infoItem: {
    flex: 1,
  },
  infoLabel: {
    ...Typography.caption,
    marginBottom: 2,
  },
  infoValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  bottomInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  bottomInfoItem: {
    alignItems: "center",
  },
  cardTitle: {
    ...Typography.h3,
    fontWeight: "700",
    marginBottom: Spacing.md,
  },
  categoryTabs: {
    flexDirection: "row",
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
  },
  categoryTabText: {
    ...Typography.small,
    fontWeight: "600",
  },
  periodTabs: {
    flexDirection: "row",
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  periodTab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    alignItems: "center",
  },
  periodTabText: {
    ...Typography.small,
    fontWeight: "600",
  },
  returnDisplay: {
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  returnLabel: {
    ...Typography.small,
    marginBottom: Spacing.xs,
  },
  returnValue: {
    ...Typography.h2,
    fontWeight: "700",
  },
  chartContainer: {
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  noChartData: {
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
    gap: Spacing.md,
  },
  noChartText: {
    ...Typography.body,
  },
  dataSourceRow: {
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
    marginTop: Spacing.sm,
    alignItems: "center",
  },
  dataSourceText: {
    ...Typography.caption,
    fontStyle: "italic",
  },
  calculatorPlaceholder: {
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
    gap: Spacing.sm,
  },
  placeholderText: {
    ...Typography.h3,
    fontWeight: "600",
  },
  placeholderSubtext: {
    ...Typography.small,
    textAlign: "center",
  },
});

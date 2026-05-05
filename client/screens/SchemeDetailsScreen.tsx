import React, { useState, useMemo, useEffect, useRef } from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Dimensions, TextInput, Animated as RNAnimated } from "react-native";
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
import { formatCurrency as formatCurrencyValue } from "@/lib/format-currency";

type ChartPeriod = "1M" | "3M" | "6M" | "1Y" | "3Y" | "5Y" | "10Y" | "15Y" | "20Y" | "YTD" | "ALL";
type ChartCategory = "short_term" | "long_term" | "ytd" | "all";
type CalculatorType = "sip" | "lumpsum" | "sip_lumpsum" | "swp";
type SWPFrequency = "monthly" | "quarterly" | "sixmonthly";

const SWP_FREQUENCIES: { id: SWPFrequency; label: string; months: number }[] = [
  { id: "monthly", label: "Monthly", months: 1 },
  { id: "quarterly", label: "Quarterly", months: 3 },
  { id: "sixmonthly", label: "Six Monthly", months: 6 },
];

const CALCULATOR_TYPES: { id: CalculatorType; label: string }[] = [
  { id: "sip", label: "SIP" },
  { id: "lumpsum", label: "Lumpsum" },
  { id: "sip_lumpsum", label: "SIP + Lumpsum" },
  { id: "swp", label: "SWP" },
];

const ALL_YEAR_OPTIONS = Array.from({ length: 40 }, (_, i) => i + 1);
const SIP_YEAR_OPTIONS = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 35, 40];

const CHART_CATEGORIES: { id: ChartCategory; label: string }[] = [
  { id: "short_term", label: "Short Term" },
  { id: "long_term", label: "Long Term" },
  { id: "ytd", label: "YTD" },
  { id: "all", label: "All" },
];

const PERIODS_BY_CATEGORY: Record<ChartCategory, ChartPeriod[]> = {
  short_term: ["1M", "3M", "6M", "1Y"],
  long_term: ["3Y", "5Y", "10Y", "15Y", "20Y"],
  ytd: ["YTD"],
  all: ["ALL"],
};

interface RiskMetrics {
  stdDev: number | null;
  sharpe: number | null;
  sortino: number | null;
}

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
  riskMetrics?: RiskMetrics;
  fundManager?: string;
  fundManagerExp?: number;
  aum?: string;
  aumDate?: string;
  expenseRatio?: string;
  fundObjective?: string;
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

function formatNavDate(dateStr: string | null): string {
  if (!dateStr) return "-";
  const dateOnly = dateStr.split(" ")[0];
  if (dateOnly.includes("/")) {
    const [year, month, day] = dateOnly.split("/");
    return `${day}/${month}/${year}`;
  }
  if (dateOnly.includes("-")) {
    const parts = dateOnly.split("-");
    if (parts[0].length === 4) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    const [day, month, year] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateOnly;
}

function getRiskColor(riskName: string, theme: any): string {
  const risk = riskName?.toLowerCase() || "";
  if (risk.includes("low")) return theme.success;
  if (risk.includes("moderate")) return theme.warning;
  if (risk.includes("high") || risk.includes("very high")) return theme.danger;
  return theme.textSecondary;
}

function getAmcAbbreviation(amcName: string): string {
  if (!amcName) return "MF";
  const words = amcName.replace(/Mutual Fund/gi, "").trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return amcName.substring(0, 2).toUpperCase();
}

function getAmcColor(amcName: string): string {
  const colors = [
    "#0A4D68", "#00C896", "#6366F1", "#EC4899", "#F59E0B", 
    "#10B981", "#8B5CF6", "#EF4444", "#3B82F6", "#14B8A6"
  ];
  let hash = 0;
  for (let i = 0; i < amcName.length; i++) {
    hash = amcName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export default function SchemeDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const route = useRoute<any>();
  const { schmId, schemeName: routeSchemeName } = route.params || {};

  const [selectedCategory, setSelectedCategory] = useState<ChartCategory>("short_term");
  const [selectedPeriod, setSelectedPeriod] = useState<ChartPeriod>("1M");
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(1);
  
  const [calcType, setCalcType] = useState<CalculatorType>("sip");
  const [sipAmount, setSipAmount] = useState("5000");
  const [sipYears, setSipYears] = useState(1);
  const [lumpsumAmount, setLumpsumAmount] = useState("100000");
  const [lumpsumYears, setLumpsumYears] = useState(1);
  const [swpInvestment, setSwpInvestment] = useState("10000000");
  const [swpInvestmentDate, setSwpInvestmentDate] = useState("");
  const [swpStartDate, setSwpStartDate] = useState("");
  const [swpEndDate, setSwpEndDate] = useState("");
  const [swpFrequency, setSwpFrequency] = useState<SWPFrequency>("monthly");
  const [swpWithdrawalAmount, setSwpWithdrawalAmount] = useState("75000");
  
  const [isCalculatorExpanded, setIsCalculatorExpanded] = useState(false);
  const [isRiskRewardExpanded, setIsRiskRewardExpanded] = useState(false);
  const [isSnapshotExpanded, setIsSnapshotExpanded] = useState(false);

  const { data, isLoading, isError } = useQuery<{ success: boolean; data: SchemeData }>({
    queryKey: ["/api/screener/scheme-details", schmId, routeSchemeName || ""],
    queryFn: async () => {
      const url = new URL("/api/screener/scheme-details", getApiUrl());
      url.searchParams.set("schmId", schmId);
      if (routeSchemeName) {
        url.searchParams.set("schemeName", routeSchemeName);
      }
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch scheme details");
      return response.json();
    },
    enabled: !!schmId,
  });

  const scheme = data?.data;

  const { data: navRangeData } = useQuery<{ success: boolean; low52w: number; high52w: number }>({
    queryKey: ['/api/nav-range', scheme?.mappingCode],
    queryFn: async () => {
      const url = new URL("/api/nav-range", getApiUrl());
      url.searchParams.set("mapping_code", scheme!.mappingCode);
      const response = await fetch(url.toString());
      return response.json();
    },
    enabled: !!scheme?.mappingCode,
    staleTime: 1000 * 60 * 60 * 24,
  });

  const navRangePosition = useMemo(() => {
    if (!navRangeData?.success || !navRangeData.low52w || !navRangeData.high52w || !scheme?.nav) return 50;
    const navValue = parseFloat(scheme.nav);
    const range = navRangeData.high52w - navRangeData.low52w;
    if (range <= 0) return 50;
    return Math.max(0, Math.min(100, ((navValue - navRangeData.low52w) / range) * 100));
  }, [navRangeData, scheme?.nav]);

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
        case "10Y": startDate.setFullYear(startDate.getFullYear() - 10); break;
        case "15Y": startDate.setFullYear(startDate.getFullYear() - 15); break;
        case "20Y": startDate.setFullYear(startDate.getFullYear() - 20); break;
      }
    }

    const filteredData = navHistory
      .map(entry => ({ date: parseDate(entry.date), nav: parseFloat(entry.nav) }))
      .filter(entry => entry.date >= startDate)
      .reverse();

    if (filteredData.length < 2) return null;

    // Check if the first data point is within 7 days of requested start date
    // If not, it means the fund didn't exist at that time
    const firstDataDate = filteredData[0].date;
    const daysDiff = (firstDataDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff > 7) return null;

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

  // Calculate max available years from NAV history
  const maxAvailableYears = useMemo(() => {
    if (!scheme?.navHistory || scheme.navHistory.length < 2) return 1;
    
    const parseDate = (dateStr: string) => {
      const [day, month, year] = dateStr.split("-").map(Number);
      return new Date(year, month - 1, day);
    };

    const dates = scheme.navHistory.map(entry => parseDate(entry.date));
    const minDate = new Date(Math.min(...dates.map(d => d.getTime())));
    const maxDate = new Date(Math.max(...dates.map(d => d.getTime())));
    const diffYears = (maxDate.getTime() - minDate.getTime()) / (1000 * 60 * 60 * 24 * 365);
    return Math.floor(diffYears);
  }, [scheme?.navHistory]);

  // Filter year options based on available NAV history
  const availableYearOptions = useMemo(() => {
    return ALL_YEAR_OPTIONS.filter(year => year <= maxAvailableYears);
  }, [maxAvailableYears]);

  // Calculate CAGR from actual NAV history for a given number of years
  const getActualCAGR = (years: number): number | null => {
    if (!scheme?.navHistory || scheme.navHistory.length < 2) return null;

    const parseDate = (dateStr: string) => {
      const [day, month, year] = dateStr.split("-").map(Number);
      return new Date(year, month - 1, day);
    };

    const today = new Date();
    const startDate = new Date(today);
    startDate.setFullYear(startDate.getFullYear() - years);

    // Filter and sort NAV data (same as chartData logic)
    const filteredData = scheme.navHistory
      .map(entry => ({ date: parseDate(entry.date), nav: parseFloat(entry.nav) }))
      .filter(entry => entry.date >= startDate)
      .sort((a, b) => a.date.getTime() - b.date.getTime()); // Sort oldest first

    if (filteredData.length < 2) return null;

    // Check if the first data point is within reasonable range of requested start date
    const firstDataDate = filteredData[0].date;
    const daysDiff = (firstDataDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24);
    if (daysDiff > 60) return null; // Fund didn't exist at that time

    const startNav = filteredData[0].nav;
    // Use second-to-last entry as end NAV (yesterday's NAV)
    const endIndex = filteredData.length > 1 ? filteredData.length - 2 : filteredData.length - 1;
    const endNav = filteredData[endIndex].nav;
    const endDate = filteredData[endIndex].date;

    const diffDays = (endDate.getTime() - filteredData[0].date.getTime()) / (1000 * 60 * 60 * 24);
    const actualYears = diffDays / 365;

    if (actualYears < 0.5 || startNav <= 0) return null;

    // Calculate CAGR
    const cagr = (Math.pow(endNav / startNav, 1 / actualYears) - 1) * 100;
    return Math.round(cagr * 100) / 100;
  };

  const handleCategoryChange = (category: ChartCategory) => {
    setSelectedCategory(category);
    const periods = PERIODS_BY_CATEGORY[category];
    setSelectedPeriod(periods[0]);
    setRangeStart(0);
    setRangeEnd(1);
  };

  const pointToPointData = useMemo(() => {
    if (!chartData || chartData.data.length < 2) return null;
    
    const dataLength = chartData.data.length;
    const startIdx = Math.floor(rangeStart * (dataLength - 1));
    const endIdx = Math.floor(rangeEnd * (dataLength - 1));
    
    if (startIdx >= endIdx) return null;
    
    const startPoint = chartData.data[startIdx];
    const endPoint = chartData.data[endIdx];
    const diffDays = (endPoint.date.getTime() - startPoint.date.getTime()) / (1000 * 60 * 60 * 24);
    const years = diffDays / 365;
    
    let returnValue: number;
    let isCAGR = false;
    
    if (years >= 1) {
      returnValue = (Math.pow(endPoint.nav / startPoint.nav, 1 / years) - 1) * 100;
      isCAGR = true;
    } else {
      returnValue = ((endPoint.nav - startPoint.nav) / startPoint.nav) * 100;
    }
    
    return {
      startDate: startPoint.date,
      endDate: endPoint.date,
      startNav: startPoint.nav,
      endNav: endPoint.nav,
      returnValue: Math.round(returnValue * 100) / 100,
      isCAGR,
      days: Math.round(diffDays),
    };
  }, [chartData, rangeStart, rangeEnd]);

  // Check if scheme is a dividend scheme (hide SWP for dividend schemes)
  const isDividendScheme = useMemo(() => {
    if (!scheme?.schemeName) return false;
    const name = scheme.schemeName.toLowerCase();
    return name.includes("div") || name.includes("dividend") || name.includes("idcw") || name.includes("distribution");
  }, [scheme?.schemeName]);

  // Filter calculator types based on scheme type
  const filteredCalculatorTypes = useMemo(() => {
    if (isDividendScheme) {
      return CALCULATOR_TYPES.filter(calc => calc.id !== "swp");
    }
    return CALCULATOR_TYPES;
  }, [isDividendScheme]);

  // Set default SWP dates based on scheme inception date
  useEffect(() => {
    if (scheme?.navHistory && scheme.navHistory.length > 0 && !swpInvestmentDate) {
      const parseDate = (dateStr: string) => {
        const [day, month, year] = dateStr.split("-").map(Number);
        return new Date(year, month - 1, day);
      };
      
      // Investment date = Inception date (oldest NAV)
      const oldestEntry = scheme.navHistory[scheme.navHistory.length - 1];
      const inceptionDate = parseDate(oldestEntry.date);
      const investDay = String(inceptionDate.getDate()).padStart(2, "0");
      const investMonth = String(inceptionDate.getMonth() + 1).padStart(2, "0");
      const investYear = inceptionDate.getFullYear();
      setSwpInvestmentDate(`${investDay}/${investMonth}/${investYear}`);
      
      // SWP Start date = 1 month after investment date
      const swpStart = new Date(inceptionDate);
      swpStart.setMonth(swpStart.getMonth() + 1);
      const startDay = String(swpStart.getDate()).padStart(2, "0");
      const startMonth = String(swpStart.getMonth() + 1).padStart(2, "0");
      const startYear = swpStart.getFullYear();
      setSwpStartDate(`${startDay}/${startMonth}/${startYear}`);
      
      // SWP End date = Yesterday
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const endDay = String(yesterday.getDate()).padStart(2, "0");
      const endMonth = String(yesterday.getMonth() + 1).padStart(2, "0");
      const endYear = yesterday.getFullYear();
      setSwpEndDate(`${endDay}/${endMonth}/${endYear}`);
    }
  }, [scheme?.navHistory, swpInvestmentDate]);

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

  if (isError || !scheme || !scheme.schmId) {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <View style={[styles.errorCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.errorText, { color: theme.text }]}>
            Unable to load scheme details
          </ThemedText>
          <ThemedText style={[styles.errorSubText, { color: theme.textSecondary }]}>
            This scheme may not be available in our database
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
        <View style={styles.schemeHeader}>
          <View style={[styles.amcIcon, { backgroundColor: getAmcColor(scheme.amcName || "") }]}>
            <ThemedText style={styles.amcIconText}>
              {getAmcAbbreviation(scheme.amcName || "")}
            </ThemedText>
          </View>
          <View style={styles.schemeNameContainer}>
            <ThemedText style={[styles.schemeName, { color: theme.text }]}>
              {toTitleCase(scheme.schemeName)}
            </ThemedText>
            <ThemedText style={[styles.schemeSubType, { color: theme.textSecondary }]}>
              {scheme.assetType || "Equity"} - {scheme.schemeType || "Fund"}
            </ThemedText>
          </View>
          <Pressable 
            style={[styles.cartIconButton, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
            onPress={() => {}}
          >
            <Feather name="shopping-cart" size={18} color={theme.primary} />
          </Pressable>
        </View>
        
        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              Inception Date
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: theme.text }]}>
              {scheme.navHistory && scheme.navHistory.length > 0 
                ? formatDate(scheme.navHistory[scheme.navHistory.length - 1].date)
                : formatDate(scheme.inceptionDate)} {scheme.schemeAge ? `(Age: ${scheme.schemeAge.toFixed(1)} Yrs)` : ""}
            </ThemedText>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoItem}>
            <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>
              1 Day NAV Change
            </ThemedText>
            <ThemedText style={[styles.infoValue, { color: (scheme.navChangePercent1D || 0) >= 0 ? theme.success : theme.danger }]}>
              {scheme.navChange1D != null ? `${scheme.navChange1D >= 0 ? "+" : ""}${scheme.navChange1D.toFixed(2)}` : "-"} ({scheme.navChangePercent1D != null ? `${scheme.navChangePercent1D >= 0 ? "+" : ""}${scheme.navChangePercent1D.toFixed(2)}%` : "-"})
            </ThemedText>
          </View>
        </View>

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <View style={styles.bottomInfoRow}>
          <View style={[styles.bottomInfoCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
            <ThemedText style={[styles.bottomInfoLabel, { color: theme.textSecondary }]}>
              Risk Degree
            </ThemedText>
            <ThemedText style={[styles.bottomInfoValue, { color: getRiskColor(scheme.riskName, theme) }]}>
              {scheme.riskName || "-"}
            </ThemedText>
          </View>
          <View style={[styles.bottomInfoCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
            <ThemedText style={[styles.bottomInfoLabel, { color: theme.textSecondary }]}>
              NAV
            </ThemedText>
            <ThemedText style={[styles.bottomInfoValue, { color: theme.text }]}>
              {scheme.nav ? `₹${parseFloat(scheme.nav).toFixed(2)}` : "-"}
            </ThemedText>
          </View>
        </View>

        {navRangeData?.success && navRangeData.low52w && navRangeData.high52w ? (
          <View style={styles.navRangeSection}>
            <View style={styles.navRangeRow}>
              <View style={styles.navEndpoint}>
                <ThemedText style={[styles.navRangeLabel, { color: theme.textSecondary }]}>52W Low NAV</ThemedText>
                <ThemedText style={[styles.navRangeValue, { color: theme.danger || '#E63946' }]}>
                  {navRangeData.low52w.toFixed(2)}
                </ThemedText>
              </View>
              <View style={styles.navEndpoint}>
                <ThemedText style={[styles.navRangeLabel, { color: theme.textSecondary }]}>52W High NAV</ThemedText>
                <ThemedText style={[styles.navRangeValue, { color: theme.success || '#22C55E' }]}>
                  {navRangeData.high52w.toFixed(2)}
                </ThemedText>
              </View>
            </View>
            <View style={[styles.navTrack, { backgroundColor: theme.border }]}>
              <View style={[styles.navTrackFill, { width: `${navRangePosition}%`, backgroundColor: theme.primary || '#0A4D68' }]} />
              <View style={[styles.navIndicator, { left: `${navRangePosition}%`, backgroundColor: theme.primary || '#0A4D68' }]}>
                <ThemedText style={styles.navIndicatorText}>
                  {scheme.nav ? parseFloat(scheme.nav).toFixed(2) : ''}
                </ThemedText>
              </View>
            </View>
          </View>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
          Returns Performance{scheme.navDate ? " " : ""}
          {scheme.navDate ? <ThemedText style={{ fontSize: 12, color: theme.textTertiary, fontWeight: "400" }}>(as on {formatNavDate(scheme.navDate)})</ThemedText> : null}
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
          <View style={styles.periodTabsRow}>
            <Pressable
              style={[styles.periodNavButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              onPress={() => {
                const periods = PERIODS_BY_CATEGORY[selectedCategory];
                const currentIndex = periods.indexOf(selectedPeriod);
                if (currentIndex > 0) {
                  setSelectedPeriod(periods[currentIndex - 1]);
                  setRangeStart(0);
                  setRangeEnd(1);
                }
              }}
            >
              <Feather name="chevron-left" size={20} color={theme.primary} />
            </Pressable>
            <View style={styles.periodTabs}>
              {PERIODS_BY_CATEGORY[selectedCategory].map(period => (
                <Pressable
                  key={period}
                  style={[
                    styles.periodTab,
                    { borderColor: selectedPeriod === period ? theme.primary : theme.border },
                    selectedPeriod === period && { backgroundColor: theme.primary + "15" },
                  ]}
                  onPress={() => {
                    setSelectedPeriod(period);
                    setRangeStart(0);
                    setRangeEnd(1);
                  }}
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
            <Pressable
              style={[styles.periodNavButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              onPress={() => {
                const periods = PERIODS_BY_CATEGORY[selectedCategory];
                const currentIndex = periods.indexOf(selectedPeriod);
                if (currentIndex < periods.length - 1) {
                  setSelectedPeriod(periods[currentIndex + 1]);
                  setRangeStart(0);
                  setRangeEnd(1);
                }
              }}
            >
              <Feather name="chevron-right" size={20} color={theme.primary} />
            </Pressable>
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

            <View style={styles.rangeSelector}>
              <ThemedText style={[styles.rangeSelectorLabel, { color: theme.textSecondary }]}>
                Point to Point Selection
              </ThemedText>
              <View style={[styles.rangeTrack, { backgroundColor: theme.backgroundSecondary }]}>
                <View 
                  style={[
                    styles.rangeHighlight, 
                    { 
                      backgroundColor: theme.primary + "40",
                      left: `${rangeStart * 100}%`,
                      right: `${(1 - rangeEnd) * 100}%`,
                    }
                  ]} 
                />
                <Pressable
                  style={[styles.rangeHandle, { left: `${rangeStart * 100}%`, backgroundColor: theme.primary }]}
                  onPress={() => {
                    const newStart = Math.max(0, rangeStart - 0.1);
                    setRangeStart(newStart);
                  }}
                >
                  <Feather name="chevron-left" size={14} color="#fff" />
                </Pressable>
                <Pressable
                  style={[styles.rangeHandle, { left: `${rangeEnd * 100}%`, backgroundColor: theme.primary }]}
                  onPress={() => {
                    const newEnd = Math.min(1, rangeEnd + 0.1);
                    setRangeEnd(newEnd);
                  }}
                >
                  <Feather name="chevron-right" size={14} color="#fff" />
                </Pressable>
              </View>
              <View style={styles.rangeButtons}>
                <View style={[styles.rangeControlGroup, { borderColor: theme.border }]}>
                  <Pressable
                    style={[styles.rangeArrowButton, { backgroundColor: theme.backgroundSecondary }]}
                    onPress={() => setRangeStart(Math.max(0, rangeStart - 0.05))}
                  >
                    <Feather name="chevron-left" size={18} color={theme.primary} />
                  </Pressable>
                  <ThemedText style={[styles.rangeControlLabel, { color: theme.text }]}>Start</ThemedText>
                  <Pressable
                    style={[styles.rangeArrowButton, { backgroundColor: theme.backgroundSecondary }]}
                    onPress={() => setRangeStart(Math.min(rangeEnd - 0.05, rangeStart + 0.05))}
                  >
                    <Feather name="chevron-right" size={18} color={theme.primary} />
                  </Pressable>
                </View>
                <View style={styles.rangeSpacer} />
                <View style={[styles.rangeControlGroup, { borderColor: theme.border }]}>
                  <Pressable
                    style={[styles.rangeArrowButton, { backgroundColor: theme.backgroundSecondary }]}
                    onPress={() => setRangeEnd(Math.max(rangeStart + 0.05, rangeEnd - 0.05))}
                  >
                    <Feather name="chevron-left" size={18} color={theme.primary} />
                  </Pressable>
                  <ThemedText style={[styles.rangeControlLabel, { color: theme.text }]}>End</ThemedText>
                  <Pressable
                    style={[styles.rangeArrowButton, { backgroundColor: theme.backgroundSecondary }]}
                    onPress={() => setRangeEnd(Math.min(1, rangeEnd + 0.05))}
                  >
                    <Feather name="chevron-right" size={18} color={theme.primary} />
                  </Pressable>
                </View>
              </View>
              {pointToPointData ? (
                <View style={[styles.pointToPointResult, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                  <View style={styles.pointToPointRow}>
                    <ThemedText style={[styles.pointToPointLabel, { color: theme.textSecondary }]}>
                      {pointToPointData.startDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </ThemedText>
                    <Feather name="arrow-right" size={16} color={theme.textSecondary} />
                    <ThemedText style={[styles.pointToPointLabel, { color: theme.textSecondary }]}>
                      {pointToPointData.endDate.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                    </ThemedText>
                  </View>
                  <View style={styles.pointToPointRow}>
                    <ThemedText style={[styles.pointToPointNav, { color: theme.text }]}>
                      ₹{pointToPointData.startNav.toFixed(2)}
                    </ThemedText>
                    <ThemedText
                      style={[
                        styles.pointToPointReturn,
                        { color: pointToPointData.returnValue >= 0 ? theme.success : theme.danger },
                      ]}
                    >
                      {pointToPointData.returnValue >= 0 ? "+" : ""}{pointToPointData.returnValue.toFixed(2)}%
                      {pointToPointData.isCAGR ? " CAGR" : " Abs"}
                    </ThemedText>
                    <ThemedText style={[styles.pointToPointNav, { color: theme.text }]}>
                      ₹{pointToPointData.endNav.toFixed(2)}
                    </ThemedText>
                  </View>
                  <ThemedText style={[styles.pointToPointDays, { color: theme.textSecondary, textAlign: 'center' }]}>
                    ({pointToPointData.days} days)
                  </ThemedText>
                </View>
              ) : null}
            </View>
          </>
        ) : (
          <View style={styles.noChartData}>
            <Feather name="bar-chart-2" size={48} color={theme.textTertiary} />
            <ThemedText style={[styles.noChartText, { color: theme.textSecondary }]}>
              No records for this chosen period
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
        <Pressable 
          style={styles.collapsibleHeader}
          onPress={() => setIsCalculatorExpanded(!isCalculatorExpanded)}
        >
          <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
            What If Calculator
          </ThemedText>
          <Feather 
            name={isCalculatorExpanded ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={theme.textSecondary} 
          />
        </Pressable>
        
        {isCalculatorExpanded ? (
        <>
        <View style={styles.calcTypeTabs}>
          {filteredCalculatorTypes.map(calc => (
            <Pressable
              key={calc.id}
              style={[
                styles.calcTypeTab,
                calcType === calc.id && { backgroundColor: theme.primary },
              ]}
              onPress={() => setCalcType(calc.id)}
            >
              <ThemedText
                style={[
                  styles.calcTypeTabText,
                  { color: calcType === calc.id ? "#fff" : theme.textSecondary },
                ]}
              >
                {calc.label}
              </ThemedText>
            </Pressable>
          ))}
        </View>

        {calcType === "sip" ? (
          <View style={styles.calcInputs}>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Monthly SIP Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={sipAmount}
                  onChangeText={setSipAmount}
                  keyboardType="numeric"
                  placeholder="5000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Min ₹100 | Max ₹1 Cr
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Investment Period
              </ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.yearScroll}>
                <View style={styles.yearOptions}>
                  {SIP_YEAR_OPTIONS.map(year => (
                    <Pressable
                      key={year}
                      style={[
                        styles.yearOption,
                        { borderColor: sipYears === year ? theme.primary : theme.border },
                        sipYears === year && { backgroundColor: theme.primary + "15" },
                      ]}
                      onPress={() => setSipYears(year)}
                    >
                      <ThemedText style={[
                        styles.yearOptionText,
                        { color: sipYears === year ? theme.primary : theme.textSecondary },
                      ]}>
                        {year}Y
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>
            {(() => {
              const monthlyAmount = parseInt(sipAmount || "0");
              const totalInvestment = monthlyAmount * 12 * sipYears;
              // Use actual CAGR from NAV history for the selected period
              const actualCAGR = getActualCAGR(sipYears);
              
              // Show error message if no NAV data available for selected period
              if (actualCAGR === null) {
                return (
                  <View style={[styles.calcResultBox, { backgroundColor: theme.warning + "15", borderWidth: 1, borderColor: theme.warning }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                      <Feather name="alert-circle" size={20} color={theme.warning} />
                      <ThemedText style={[styles.calcResultLabel, { color: theme.warning, flex: 1 }]}>
                        NAV data not available for {sipYears} year period. Please check the scheme inception date - this scheme may not have {sipYears} years of history.
                      </ThemedText>
                    </View>
                  </View>
                );
              }
              
              const annualReturn = actualCAGR;
              const monthlyRate = annualReturn / 100 / 12;
              const months = sipYears * 12;
              const finalValue = monthlyRate > 0 
                ? monthlyAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
                : totalInvestment;
              const growth = finalValue - totalInvestment;
              const investedPercent = totalInvestment > 0 ? (totalInvestment / finalValue) * 100 : 50;
              const xirr = annualReturn;
              
              return (
                <View style={[styles.calcResultBox, { backgroundColor: theme.backgroundSecondary }]}>
                  <View style={styles.calcChartContainer}>
                    <View style={styles.calcChartBar}>
                      <View style={[styles.calcChartInvested, { width: `${investedPercent}%`, backgroundColor: theme.primary }]} />
                      <View style={[styles.calcChartGrowth, { width: `${100 - investedPercent}%`, backgroundColor: theme.success }]} />
                    </View>
                    <View style={styles.calcChartLegend}>
                      <View style={styles.calcLegendItem}>
                        <View style={[styles.calcLegendDot, { backgroundColor: theme.primary }]} />
                        <ThemedText style={[styles.calcLegendText, { color: theme.textSecondary }]}>
                          Invested: {formatCurrencyValue(totalInvestment)}
                        </ThemedText>
                      </View>
                      <View style={styles.calcLegendItem}>
                        <View style={[styles.calcLegendDot, { backgroundColor: theme.success }]} />
                        <ThemedText style={[styles.calcLegendText, { color: theme.textSecondary }]}>
                          Growth: {formatCurrencyValue(growth)}
                        </ThemedText>
                      </View>
                    </View>
                  </View>
                  <View style={styles.calcMetricsRow}>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Installments</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{months}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Final Value</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(finalValue)}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>XIRR</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.success }]}>{xirr.toFixed(2)}% p.a.</ThemedText>
                    </View>
                  </View>
                </View>
              );
            })()}
          </View>
        ) : calcType === "lumpsum" ? (
          <View style={styles.calcInputs}>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Lumpsum Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={lumpsumAmount}
                  onChangeText={setLumpsumAmount}
                  keyboardType="numeric"
                  placeholder="100000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Min ₹100 | Max ₹1 Cr
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Investment Period
              </ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.yearScroll}>
                <View style={styles.yearOptions}>
                  {SIP_YEAR_OPTIONS.map(year => (
                    <Pressable
                      key={year}
                      style={[
                        styles.yearOption,
                        { borderColor: lumpsumYears === year ? theme.primary : theme.border },
                        lumpsumYears === year && { backgroundColor: theme.primary + "15" },
                      ]}
                      onPress={() => setLumpsumYears(year)}
                    >
                      <ThemedText style={[
                        styles.yearOptionText,
                        { color: lumpsumYears === year ? theme.primary : theme.textSecondary },
                      ]}>
                        {year}Y
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>
            {(() => {
              const investment = parseInt(lumpsumAmount || "0");
              // Use actual CAGR from NAV history for the selected period
              const actualCAGR = getActualCAGR(lumpsumYears);
              
              // Show error message if no NAV data available for selected period
              if (actualCAGR === null) {
                return (
                  <View style={[styles.calcResultBox, { backgroundColor: theme.warning + "15", borderWidth: 1, borderColor: theme.warning }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                      <Feather name="alert-circle" size={20} color={theme.warning} />
                      <ThemedText style={[styles.calcResultLabel, { color: theme.warning, flex: 1 }]}>
                        NAV data not available for {lumpsumYears} year period. Please check the scheme inception date - this scheme may not have {lumpsumYears} years of history.
                      </ThemedText>
                    </View>
                  </View>
                );
              }
              
              const annualReturn = actualCAGR;
              const rate = annualReturn / 100;
              const years = lumpsumYears;
              const finalValue = investment * Math.pow(1 + rate, years);
              const finalMultiplier = finalValue / investment;
              
              const milestones: { year: number; multiplier: number; label: string }[] = [];
              milestones.push({ year: 0, multiplier: 1, label: "1x" });
              
              for (let mult = 2; mult <= Math.floor(finalMultiplier); mult++) {
                const yearsToReach = Math.log(mult) / Math.log(1 + rate);
                if (yearsToReach <= years) {
                  milestones.push({ year: yearsToReach, multiplier: mult, label: `${mult}x` });
                }
              }
              
              milestones.push({ year: years, multiplier: finalMultiplier, label: `${finalMultiplier.toFixed(1)}x` });
              
              const maxBarHeight = 80;
              const chartWidth = 280;
              
              return (
                <View style={[styles.calcResultBox, { backgroundColor: theme.backgroundSecondary }]}>
                  <View style={styles.lumpsumChartContainer}>
                    <View style={[styles.lumpsumChartArea, { height: maxBarHeight + 30 }]}>
                      {milestones.map((milestone, index) => {
                        const barHeight = (milestone.multiplier / finalMultiplier) * maxBarHeight;
                        const leftPos = years > 0 ? (milestone.year / years) * chartWidth : 0;
                        return (
                          <View 
                            key={index} 
                            style={[
                              styles.lumpsumBarContainer, 
                              { left: leftPos }
                            ]}
                          >
                            <ThemedText style={[styles.lumpsumBarLabel, { color: theme.primary }]}>
                              {milestone.label}
                            </ThemedText>
                            <View 
                              style={[
                                styles.lumpsumBar, 
                                { 
                                  height: barHeight, 
                                  backgroundColor: index === milestones.length - 1 ? theme.success : theme.primary 
                                }
                              ]} 
                            />
                          </View>
                        );
                      })}
                    </View>
                    <View style={[styles.lumpsumAxisLine, { backgroundColor: theme.border, width: chartWidth }]} />
                    <View style={[styles.lumpsumAxisLabels, { width: chartWidth }]}>
                      <ThemedText style={[styles.lumpsumAxisLabel, { color: theme.textTertiary }]}>0</ThemedText>
                      <ThemedText style={[styles.lumpsumAxisLabel, { color: theme.textTertiary }]}>{years}Y</ThemedText>
                    </View>
                  </View>
                  <View style={styles.calcMetricsRow}>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Investment</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(investment)}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Final Value</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(finalValue)}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>CAGR</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.success }]}>{annualReturn.toFixed(2)}%</ThemedText>
                    </View>
                  </View>
                </View>
              );
            })()}
          </View>
        ) : calcType === "sip_lumpsum" ? (
          <View style={styles.calcInputs}>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Monthly SIP Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={sipAmount}
                  onChangeText={setSipAmount}
                  keyboardType="numeric"
                  placeholder="5000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Min ₹100 | Max ₹1 Cr
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Initial Lumpsum Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={lumpsumAmount}
                  onChangeText={setLumpsumAmount}
                  keyboardType="numeric"
                  placeholder="100000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Min ₹100 | Max ₹1 Cr
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Investment Period
              </ThemedText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.yearScroll}>
                <View style={styles.yearOptions}>
                  {SIP_YEAR_OPTIONS.map(year => (
                    <Pressable
                      key={year}
                      style={[
                        styles.yearOption,
                        { borderColor: sipYears === year ? theme.primary : theme.border },
                        sipYears === year && { backgroundColor: theme.primary + "15" },
                      ]}
                      onPress={() => { setSipYears(year); setLumpsumYears(year); }}
                    >
                      <ThemedText style={[
                        styles.yearOptionText,
                        { color: sipYears === year ? theme.primary : theme.textSecondary },
                      ]}>
                        {year}Y
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>
            </View>
            {(() => {
              const actualCAGR = getActualCAGR(sipYears);
              
              // Show error message if no NAV data available for selected period
              if (actualCAGR === null) {
                return (
                  <View style={[styles.calcResultBox, { backgroundColor: theme.warning + "15", borderWidth: 1, borderColor: theme.warning }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                      <Feather name="alert-circle" size={20} color={theme.warning} />
                      <ThemedText style={[styles.calcResultLabel, { color: theme.warning, flex: 1 }]}>
                        NAV data not available for {sipYears} year period. Please check the scheme inception date.
                      </ThemedText>
                    </View>
                  </View>
                );
              }
              
              const monthlyAmount = parseInt(sipAmount || "0");
              const lumpsum = parseInt(lumpsumAmount || "0");
              const annualReturn = actualCAGR;
              const monthlyRate = annualReturn / 100 / 12;
              const months = sipYears * 12;
              const sipFinalValue = monthlyRate > 0 
                ? monthlyAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate)
                : monthlyAmount * months;
              const lumpsumFinalValue = lumpsum * Math.pow(1 + annualReturn / 100, sipYears);
              const totalFinalValue = sipFinalValue + lumpsumFinalValue;
              const totalInvestment = lumpsum + (monthlyAmount * 12 * sipYears);
              const growth = totalFinalValue - totalInvestment;
              
              return (
                <View style={[styles.calcResultBox, { backgroundColor: theme.backgroundSecondary }]}>
                  <View style={styles.calcMetricsRow}>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Investment</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(totalInvestment)}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Final Value</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(totalFinalValue)}</ThemedText>
                    </View>
                    <View style={styles.calcMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>CAGR</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.success }]}>{annualReturn.toFixed(2)}%</ThemedText>
                    </View>
                  </View>
                </View>
              );
            })()}
          </View>
        ) : (
          <View style={styles.calcInputs}>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Investment Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={swpInvestment}
                  onChangeText={setSwpInvestment}
                  keyboardType="numeric"
                  placeholder="10000000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Default ₹1 Cr | Min ₹1 L | Max ₹5 Cr
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Investment Start Date
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <Feather name="calendar" size={16} color={theme.textSecondary} />
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={swpInvestmentDate}
                  onChangeText={setSwpInvestmentDate}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Default: Scheme Inception Date
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                SWP Start Date
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <Feather name="calendar" size={16} color={theme.textSecondary} />
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={swpStartDate}
                  onChangeText={setSwpStartDate}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Default: 1 month after investment
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                SWP End Date
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <Feather name="calendar" size={16} color={theme.textSecondary} />
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={swpEndDate}
                  onChangeText={setSwpEndDate}
                  placeholder="DD/MM/YYYY"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Default: Yesterday
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Withdrawal Amount
              </ThemedText>
              <View style={[styles.calcInputField, { borderColor: theme.border }]}>
                <ThemedText style={[styles.currencyPrefix, { color: theme.textSecondary }]}>₹</ThemedText>
                <TextInput
                  style={[styles.calcInput, { color: theme.text }]}
                  value={swpWithdrawalAmount}
                  onChangeText={setSwpWithdrawalAmount}
                  keyboardType="numeric"
                  placeholder="50000"
                  placeholderTextColor={theme.textTertiary}
                />
              </View>
              <ThemedText style={[styles.calcInputHint, { color: theme.textTertiary }]}>
                Default: ₹750 per lakh of investment
              </ThemedText>
            </View>
            <View style={styles.calcInputRow}>
              <ThemedText style={[styles.calcInputLabel, { color: theme.text }]}>
                Frequency
              </ThemedText>
              <View style={styles.frequencyOptions}>
                {SWP_FREQUENCIES.map(freq => (
                  <Pressable
                    key={freq.id}
                    style={[
                      styles.frequencyOption,
                      { borderColor: swpFrequency === freq.id ? theme.primary : theme.border },
                      swpFrequency === freq.id && { backgroundColor: theme.primary + "15" },
                    ]}
                    onPress={() => setSwpFrequency(freq.id)}
                  >
                    <ThemedText style={[
                      styles.frequencyOptionText,
                      { color: swpFrequency === freq.id ? theme.primary : theme.textSecondary },
                    ]}>
                      {freq.label}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </View>
            {(() => {
              const investment = parseInt(swpInvestment || "0");
              const withdrawal = parseInt(swpWithdrawalAmount || "0");
              const frequency = SWP_FREQUENCIES.find(f => f.id === swpFrequency)?.months || 1;
              
              // Parse dates
              const parseInputDate = (dateStr: string) => {
                const parts = dateStr.split("/");
                if (parts.length !== 3) return null;
                const [day, month, year] = parts.map(Number);
                return new Date(year, month - 1, day);
              };
              
              const investDate = parseInputDate(swpInvestmentDate);
              const startDate = parseInputDate(swpStartDate);
              const endDate = parseInputDate(swpEndDate);
              
              if (!investDate || !startDate || !endDate || investment <= 0 || withdrawal <= 0) {
                return (
                  <View style={[styles.calcResultBox, { backgroundColor: theme.backgroundSecondary }]}>
                    <ThemedText style={[styles.calcResultLabel, { color: theme.textSecondary }]}>
                      Please enter valid dates and amounts
                    </ThemedText>
                  </View>
                );
              }
              
              // Calculate number of withdrawals
              const monthsDiff = (endDate.getFullYear() - startDate.getFullYear()) * 12 + (endDate.getMonth() - startDate.getMonth());
              const numWithdrawals = Math.floor(monthsDiff / frequency) + 1;
              const totalWithdrawn = withdrawal * numWithdrawals;
              
              // Get CAGR for growth calculation
              const years = (endDate.getTime() - investDate.getTime()) / (1000 * 60 * 60 * 24 * 365);
              const actualCAGR = years >= 1 ? getActualCAGR(Math.floor(years)) : getActualCAGR(1);
              
              if (actualCAGR === null) {
                return (
                  <View style={[styles.calcResultBox, { backgroundColor: theme.warning + "15", borderWidth: 1, borderColor: theme.warning }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                      <Feather name="alert-circle" size={20} color={theme.warning} />
                      <ThemedText style={[styles.calcResultLabel, { color: theme.warning, flex: 1 }]}>
                        NAV data not available for the selected period. Please check the scheme inception date.
                      </ThemedText>
                    </View>
                  </View>
                );
              }
              
              // SWP calculation with cash flows for XIRR
              const monthlyRate = actualCAGR / 100 / 12;
              let balance = investment;
              let totalMonths = (endDate.getFullYear() - investDate.getFullYear()) * 12 + (endDate.getMonth() - investDate.getMonth());
              let withdrawalMonthStart = (startDate.getFullYear() - investDate.getFullYear()) * 12 + (startDate.getMonth() - investDate.getMonth());
              
              // Build cash flows for XIRR: [amount, days from start]
              const cashFlows: { amount: number; days: number }[] = [];
              cashFlows.push({ amount: -investment, days: 0 }); // Initial investment (outflow)
              
              for (let month = 1; month <= totalMonths; month++) {
                balance = balance * (1 + monthlyRate);
                if (month >= withdrawalMonthStart && ((month - withdrawalMonthStart) % frequency === 0)) {
                  const actualWithdrawal = Math.min(withdrawal, balance);
                  balance = Math.max(0, balance - actualWithdrawal);
                  cashFlows.push({ amount: actualWithdrawal, days: month * 30 }); // SWP withdrawal (inflow)
                }
              }
              
              const finalBalance = Math.max(0, balance);
              cashFlows.push({ amount: finalBalance, days: totalMonths * 30 }); // Final balance (inflow)
              
              // Calculate XIRR using Newton-Raphson method
              const calculateXIRR = (flows: { amount: number; days: number }[]): number | null => {
                const dayToYear = (d: number) => d / 365;
                
                const npv = (rate: number) => {
                  return flows.reduce((sum, cf) => {
                    return sum + cf.amount / Math.pow(1 + rate, dayToYear(cf.days));
                  }, 0);
                };
                
                const npvDerivative = (rate: number) => {
                  return flows.reduce((sum, cf) => {
                    const t = dayToYear(cf.days);
                    return sum - t * cf.amount / Math.pow(1 + rate, t + 1);
                  }, 0);
                };
                
                let rate = 0.1; // Initial guess 10%
                for (let i = 0; i < 100; i++) {
                  const npvVal = npv(rate);
                  const derivative = npvDerivative(rate);
                  if (Math.abs(derivative) < 1e-10) break;
                  const newRate = rate - npvVal / derivative;
                  if (Math.abs(newRate - rate) < 1e-7) {
                    return newRate * 100;
                  }
                  rate = newRate;
                  if (rate < -0.99 || rate > 10) return null; // Convergence failed
                }
                return rate * 100;
              };
              
              const xirr = calculateXIRR(cashFlows);
              
              return (
                <View style={[styles.calcResultBox, { backgroundColor: theme.backgroundSecondary }]}>
                  <View style={styles.swpMetricsGrid}>
                    <View style={styles.swpMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Total Invested</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{formatCurrencyValue(investment)}</ThemedText>
                    </View>
                    <View style={styles.swpMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>SWP Installments</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.text }]}>{numWithdrawals}</ThemedText>
                    </View>
                    <View style={styles.swpMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Total SWP Value</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.success }]}>{formatCurrencyValue(totalWithdrawn)}</ThemedText>
                    </View>
                    <View style={styles.swpMetricItem}>
                      <ThemedText style={[styles.calcMetricLabel, { color: theme.textSecondary }]}>Current Value</ThemedText>
                      <ThemedText style={[styles.calcMetricValue, { color: theme.primary }]}>{formatCurrencyValue(finalBalance)}</ThemedText>
                    </View>
                  </View>
                  <View style={[styles.swpXirrRow, { borderTopColor: theme.border }]}>
                    <ThemedText style={[styles.swpXirrLabel, { color: theme.textSecondary }]}>Scheme XIRR</ThemedText>
                    <ThemedText style={[styles.swpXirrValue, { color: xirr !== null && xirr >= 0 ? theme.success : theme.danger }]}>
                      {xirr !== null ? `${xirr >= 0 ? "+" : ""}${xirr.toFixed(2)}% p.a.` : "N/A"}
                    </ThemedText>
                  </View>
                </View>
              );
            })()}
          </View>
        )}
        </>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Pressable 
          style={styles.collapsibleHeader}
          onPress={() => setIsRiskRewardExpanded(!isRiskRewardExpanded)}
        >
          <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
            Risk-Reward Ratio
          </ThemedText>
          <Feather 
            name={isRiskRewardExpanded ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={theme.textSecondary} 
          />
        </Pressable>
        
        {isRiskRewardExpanded ? (
        <>
        <View style={styles.riskMetricsGrid}>
          <View style={[styles.riskMetricItem, { borderColor: theme.border }]}>
            <ThemedText style={[styles.riskMetricLabel, { color: theme.textSecondary }]}>
              Std Dev
            </ThemedText>
            <ThemedText style={[styles.riskMetricValue, { color: theme.text }]}>
              {scheme?.riskMetrics?.stdDev ? `${scheme.riskMetrics.stdDev.toFixed(2)}%` : "-"}
            </ThemedText>
            <ThemedText style={[styles.riskMetricDesc, { color: theme.textTertiary }]}>
              Volatility
            </ThemedText>
          </View>
          
          <View style={[styles.riskMetricItem, { borderColor: theme.border }]}>
            <ThemedText style={[styles.riskMetricLabel, { color: theme.textSecondary }]}>
              Sharpe
            </ThemedText>
            <ThemedText style={[styles.riskMetricValue, { color: theme.text }]}>
              {scheme?.riskMetrics?.sharpe?.toFixed(2) ?? "-"}
            </ThemedText>
            <ThemedText style={[styles.riskMetricDesc, { color: theme.textTertiary }]}>
              Risk-adjusted return
            </ThemedText>
          </View>
          
          <View style={[styles.riskMetricItem, styles.riskMetricItemFull, { borderColor: theme.border }]}>
            <ThemedText style={[styles.riskMetricLabel, { color: theme.textSecondary }]}>
              Sortino
            </ThemedText>
            <ThemedText style={[styles.riskMetricValue, { color: theme.text }]}>
              {scheme?.riskMetrics?.sortino?.toFixed(2) ?? "-"}
            </ThemedText>
            <ThemedText style={[styles.riskMetricDesc, { color: theme.textTertiary }]}>
              Downside risk-adjusted
            </ThemedText>
          </View>
        </View>
        
        <View style={[styles.dataSourceRow, { borderTopColor: theme.border }]}>
          <ThemedText style={[styles.dataSourceText, { color: theme.textTertiary }]}>
            Based on 3-year rolling data
          </ThemedText>
        </View>
        </>
        ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Pressable 
          style={styles.collapsibleHeader}
          onPress={() => setIsSnapshotExpanded(!isSnapshotExpanded)}
        >
          <ThemedText style={[styles.cardTitle, { color: theme.text }]}>
            Other Snapshot
          </ThemedText>
          <Feather 
            name={isSnapshotExpanded ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={theme.textSecondary} 
          />
        </Pressable>
        
        {isSnapshotExpanded ? (
        <View style={styles.snapshotGrid}>
          <View style={styles.snapshotItem}>
            <ThemedText style={[styles.snapshotLabel, { color: theme.textSecondary }]}>
              Fund Manager
            </ThemedText>
            <ThemedText style={[styles.snapshotValue, { color: theme.text }]}>
              {scheme?.fundManager || "Not Available"}
            </ThemedText>
            {scheme?.fundManagerExp ? (
              <ThemedText style={[styles.snapshotSubValue, { color: theme.textTertiary }]}>
                {scheme.fundManagerExp} years experience
              </ThemedText>
            ) : null}
          </View>
          
          <View style={styles.snapshotItem}>
            <ThemedText style={[styles.snapshotLabel, { color: theme.textSecondary }]}>
              Fund AUM
            </ThemedText>
            <ThemedText style={[styles.snapshotValue, { color: theme.text }]}>
              {scheme?.aum || "Not Available"}
            </ThemedText>
            {scheme?.aumDate ? (
              <ThemedText style={[styles.snapshotSubValue, { color: theme.textTertiary }]}>
                as on {formatNavDate(scheme.aumDate)}
              </ThemedText>
            ) : null}
          </View>
          
          <View style={styles.snapshotItem}>
            <ThemedText style={[styles.snapshotLabel, { color: theme.textSecondary }]}>
              Risk Degree
            </ThemedText>
            <ThemedText style={[styles.snapshotValue, { color: getRiskColor(scheme?.riskName || "", theme) }]}>
              {scheme?.riskName ? toTitleCase(scheme.riskName) : "Not Available"}
            </ThemedText>
          </View>
          
          <View style={styles.snapshotItem}>
            <ThemedText style={[styles.snapshotLabel, { color: theme.textSecondary }]}>
              Fund Inception Date
            </ThemedText>
            <ThemedText style={[styles.snapshotValue, { color: theme.text }]}>
              {scheme?.navHistory && scheme.navHistory.length > 0 
                ? formatDate(scheme.navHistory[scheme.navHistory.length - 1].date)
                : (scheme?.inceptionDate ? formatDate(scheme.inceptionDate) : "Not Available")}
            </ThemedText>
            {scheme?.schemeAge ? (
              <ThemedText style={[styles.snapshotSubValue, { color: theme.textTertiary }]}>
                {scheme.schemeAge.toFixed(1)} years old
              </ThemedText>
            ) : null}
          </View>
          
          <View style={[styles.snapshotItem, styles.snapshotItemFull]}>
            <ThemedText style={[styles.snapshotLabel, { color: theme.textSecondary }]}>
              Fund Objective
            </ThemedText>
            <ThemedText style={[styles.snapshotObjective, { color: theme.text }]}>
              {scheme?.fundObjective || "The scheme aims to generate long-term capital appreciation by investing in a diversified portfolio of securities."}
            </ThemedText>
          </View>
        </View>
        ) : null}
      </View>

      <View style={[styles.disclaimerCard, { backgroundColor: theme.warning + "15", borderColor: theme.warning }]}>
        <View style={styles.disclaimerHeader}>
          <Feather name="alert-triangle" size={18} color={theme.warning} />
          <ThemedText style={[styles.disclaimerTitle, { color: theme.warning }]}>
            Disclaimer
          </ThemedText>
        </View>
        <ThemedText style={[styles.disclaimerText, { color: theme.textSecondary }]}>
          Mutual Fund investments are subject to market risks, read all scheme related documents carefully. The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. The Mutual Fund is not guaranteeing or assuring any dividend under any of the schemes and the same is subject to the availability and adequacy of distributable surplus. Investors are requested to review the prospectus carefully and obtain expert professional advice with regard to specific legal, tax and financial implications of the investment/participation in the scheme.
        </ThemedText>
      </View>
    </ScrollView>
  );
}

function NAVChart({ data, width, height, theme }: { data: { date: Date; nav: number }[]; width: number; height: number; theme: any }) {
  const animatedValue = useRef(new RNAnimated.Value(0)).current;
  const [animProgress, setAnimProgress] = useState(0);

  useEffect(() => {
    animatedValue.setValue(0);
    setAnimProgress(0);
    const animation = RNAnimated.timing(animatedValue, {
      toValue: 1,
      duration: 1200,
      useNativeDriver: false,
    });
    
    const listener = animatedValue.addListener(({ value }) => {
      setAnimProgress(value);
    });
    
    animation.start();
    
    return () => {
      animatedValue.removeListener(listener);
      animation.stop();
    };
  }, [data]);

  if (data.length < 2) return null;

  const padding = { top: 20, right: 10, bottom: 30, left: 50 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  const minNav = Math.min(...data.map(d => d.nav));
  const maxNav = Math.max(...data.map(d => d.nav));
  const navRange = maxNav - minNav || 1;

  const xScale = (i: number) => padding.left + (i / (data.length - 1)) * chartWidth;
  const yScale = (nav: number) => padding.top + chartHeight - ((nav - minNav) / navRange) * chartHeight;

  const visiblePoints = Math.max(2, Math.floor(data.length * animProgress));
  const visibleData = data.slice(0, visiblePoints);

  const pathD = visibleData
    .map((d, i) => `${i === 0 ? "M" : "L"} ${xScale(i)} ${yScale(d.nav)}`)
    .join(" ");

  const isPositive = data[data.length - 1].nav >= data[0].nav;
  const lineColor = isPositive ? theme.success : theme.danger;

  const yLabels = [minNav, (minNav + maxNav) / 2, maxNav].map(v => v.toFixed(2));
  
  const showEndCircle = animProgress >= 0.98;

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
      {showEndCircle ? (
        <Circle cx={xScale(data.length - 1)} cy={yScale(data[data.length - 1].nav)} r={4} fill={lineColor} />
      ) : null}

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
  errorSubText: {
    ...Typography.body,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  card: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  schemeHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  amcIcon: {
    width: 44,
    height: 44,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  amcIconText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  schemeNameContainer: {
    flex: 1,
  },
  schemeName: {
    ...Typography.h3,
    fontWeight: "700",
  },
  schemeSubType: {
    ...Typography.small,
    marginTop: 2,
  },
  cartIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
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
    fontSize: 14,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  bottomInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  bottomInfoCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  bottomInfoLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  bottomInfoValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  navRangeSection: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  navRangeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  navEndpoint: {
    alignItems: "center",
  },
  navRangeLabel: {
    ...Typography.caption,
    fontSize: 11,
  },
  navRangeValue: {
    ...Typography.body,
    fontWeight: "700",
    fontSize: 14,
  },
  navTrack: {
    height: 6,
    borderRadius: 3,
    marginTop: 4,
    position: "relative" as const,
  },
  navTrackFill: {
    height: 6,
    borderRadius: 3,
  },
  navIndicator: {
    position: "absolute" as const,
    top: -10,
    marginLeft: -24,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  navIndicatorText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700" as const,
  },
  bottomInfoSubLabel: {
    ...Typography.caption,
    marginTop: 2,
  },
  bottomInfoDate: {
    ...Typography.caption,
    marginTop: 2,
  },
  bottomInfoItem: {
    alignItems: "center",
  },
  cardTitle: {
    ...Typography.h3,
    fontWeight: "700",
    marginBottom: Spacing.md,
  },
  collapsibleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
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
  periodTabsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  periodNavButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  periodTabs: {
    flex: 1,
    flexDirection: "row",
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
  rangeSelector: {
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  rangeSelectorLabel: {
    ...Typography.small,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  rangeTrack: {
    height: 8,
    borderRadius: 4,
    position: "relative",
    marginHorizontal: 12,
    marginBottom: Spacing.md,
  },
  rangeHighlight: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 4,
  },
  rangeHandle: {
    position: "absolute",
    top: -8,
    width: 24,
    height: 24,
    borderRadius: 12,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  rangeButtons: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  rangeControlGroup: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    overflow: "hidden",
  },
  rangeArrowButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  rangeControlLabel: {
    ...Typography.small,
    fontWeight: "600",
    paddingHorizontal: Spacing.sm,
  },
  rangeAdjustButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    gap: 2,
  },
  rangeButtonText: {
    ...Typography.caption,
    fontWeight: "600",
  },
  rangeSpacer: {
    flex: 1,
  },
  pointToPointResult: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  pointToPointRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  pointToPointLabel: {
    ...Typography.small,
    fontWeight: "500",
  },
  pointToPointNav: {
    ...Typography.body,
    fontWeight: "600",
  },
  pointToPointDays: {
    ...Typography.caption,
  },
  pointToPointReturn: {
    ...Typography.h3,
    fontWeight: "700",
    textAlign: "center",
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
  calcTypeTabs: {
    flexDirection: "row",
    marginBottom: Spacing.lg,
    gap: Spacing.xs,
  },
  calcTypeTab: {
    flex: 1,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  calcTypeTabText: {
    ...Typography.small,
    fontWeight: "600",
    textAlign: "center",
  },
  calcInputs: {
    gap: Spacing.lg,
  },
  calcInputRow: {
    gap: Spacing.xs,
  },
  calcInputLabel: {
    ...Typography.body,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  calcInputField: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
  },
  currencyPrefix: {
    ...Typography.body,
    fontWeight: "600",
  },
  calcInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 0,
  },
  calcInputHint: {
    ...Typography.caption,
    marginTop: Spacing.xs,
  },
  yearScroll: {
    marginTop: Spacing.xs,
  },
  yearOptions: {
    flexDirection: "row",
    gap: Spacing.xs,
    paddingVertical: Spacing.xs,
  },
  yearOption: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    minWidth: 48,
    alignItems: "center",
  },
  yearOptionText: {
    ...Typography.small,
    fontWeight: "600",
  },
  frequencyOptions: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  frequencyOption: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    flex: 1,
    alignItems: "center",
  },
  frequencyOptionText: {
    ...Typography.small,
    fontWeight: "600",
  },
  swpMetricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  swpMetricItem: {
    width: "48%",
    alignItems: "center",
    paddingVertical: Spacing.sm,
  },
  swpXirrRow: {
    borderTopWidth: 1,
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  swpXirrLabel: {
    ...Typography.body,
    fontWeight: "600",
  },
  swpXirrValue: {
    ...Typography.h3,
    fontWeight: "700",
  },
  calcResultBox: {
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    marginTop: Spacing.sm,
  },
  calcResultLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  calcResultValue: {
    ...Typography.h3,
    fontWeight: "700",
  },
  calcChartContainer: {
    width: "100%",
    marginBottom: Spacing.md,
  },
  calcChartBar: {
    flexDirection: "row",
    height: 24,
    borderRadius: BorderRadius.xs,
    overflow: "hidden",
    marginBottom: Spacing.sm,
  },
  calcChartInvested: {
    height: "100%",
  },
  calcChartGrowth: {
    height: "100%",
  },
  calcChartLegend: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.lg,
  },
  calcLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  calcLegendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  calcLegendText: {
    ...Typography.small,
  },
  calcMetricsRow: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.1)",
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  calcMetricItem: {
    alignItems: "center",
    minWidth: 80,
    paddingHorizontal: Spacing.md,
  },
  calcMetricLabel: {
    ...Typography.caption,
    marginBottom: 4,
    textAlign: "center",
  },
  calcMetricValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  lumpsumChartContainer: {
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  lumpsumChartArea: {
    position: "relative",
    width: 280,
    justifyContent: "flex-end",
  },
  lumpsumBarContainer: {
    position: "absolute",
    bottom: 0,
    alignItems: "center",
  },
  lumpsumBar: {
    width: 4,
    borderRadius: 2,
  },
  lumpsumBarLabel: {
    ...Typography.caption,
    fontWeight: "600",
    marginBottom: 2,
  },
  lumpsumAxisLine: {
    height: 1,
    marginTop: Spacing.xs,
  },
  lumpsumAxisLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
  lumpsumAxisLabel: {
    ...Typography.caption,
  },
  riskMetricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  riskMetricItem: {
    width: "48%",
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    alignItems: "center",
  },
  riskMetricItemFull: {
    width: "100%",
  },
  riskMetricLabel: {
    ...Typography.caption,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  riskMetricValue: {
    ...Typography.h3,
    fontWeight: "700",
    marginBottom: Spacing.xs,
  },
  riskMetricDesc: {
    ...Typography.caption,
    textAlign: "center",
  },
  snapshotGrid: {
    gap: Spacing.md,
  },
  snapshotItem: {
    marginBottom: Spacing.sm,
  },
  snapshotItemFull: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  snapshotLabel: {
    ...Typography.caption,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  snapshotValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  snapshotSubValue: {
    ...Typography.caption,
    marginTop: 2,
  },
  snapshotObjective: {
    ...Typography.body,
    lineHeight: 22,
  },
  disclaimerCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  disclaimerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  disclaimerTitle: {
    ...Typography.body,
    fontWeight: "700",
  },
  disclaimerText: {
    ...Typography.small,
    lineHeight: 20,
  },
});

import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";

interface XIRRResponse {
  success: boolean;
  sinceInceptionCagr: string;
  assets: Record<string, string>;
}

interface PortfolioResponse {
  result?: Array<{
    folio?: Array<{
      folio: string;
      schemes?: Array<{
        schemename: string;
        assettype: string;
        totpur: string | number;
        totred: string | number;
        totdivr: string | number;
        totdivp: string | number;
        curval: string | number;
      }>;
    }>;
  }>;
}

interface AssetData {
  invested: number;
  withdrawn: number;
  currentValue: number;
  holdings: Array<{
    schemeName: string;
    folio: string;
    invested: number;
    withdrawn: number;
    net: number;
    currentValue: number;
  }>;
}

const formatIndianNumber = (num: number): string => {
  if (num === 0) return "0";
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  
  if (absNum >= 10000000) {
    return (isNegative ? "-" : "") + (absNum / 10000000).toFixed(2) + " Cr";
  } else if (absNum >= 100000) {
    return (isNegative ? "-" : "") + (absNum / 100000).toFixed(2) + " L";
  } else if (absNum >= 1000) {
    return (isNegative ? "-" : "") + (absNum / 1000).toFixed(2) + " K";
  }
  return (isNegative ? "-" : "") + absNum.toFixed(0);
};

const parseNum = (val: any): number => {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    return parseFloat(val.replace(/,/g, '')) || 0;
  }
  return 0;
};

const ASSET_COLORS: Record<string, string> = {
  "Equity": "#10B981",
  "Debt": "#3B82F6",
  "Hybrid": "#8B5CF6",
  "Liquid": "#06B6D4",
  "Others - Mutual Funds": "#F59E0B",
  "Other": "#6B7280",
};

const getAssetColor = (assetType: string): string => {
  return ASSET_COLORS[assetType] || ASSET_COLORS["Other"];
};

export default function AssetwisePerformanceScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const [expandedAssets, setExpandedAssets] = useState<Set<string>>(new Set());

  const buildQueryParams = () => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
      params.invid = String(selectedMemberId);
    }
    return params;
  };

  const { data: xirrData, isLoading: xirrLoading, isError: xirrError } = useQuery<XIRRResponse>({
    queryKey: ["/api/xirr", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const baseUrl = getApiUrl();
      const url = new URL("/api/xirr", baseUrl);
      const params = buildQueryParams();
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch XIRR");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

  const { data: portfolioData, isLoading: portfolioLoading } = useQuery<PortfolioResponse>({
    queryKey: ["/api/portfolio-summary", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio", baseUrl);
      const params = buildQueryParams();
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch portfolio");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

  const overallXirr = xirrData?.sinceInceptionCagr || "0%";
  const assetXirr = xirrData?.assets || {};
  const assetEntries = Object.entries(assetXirr)
    .filter(([_, value]) => value && value.trim() !== "")
    .sort((a, b) => {
      const xirrA = parseFloat(a[1].replace("%", "")) || 0;
      const xirrB = parseFloat(b[1].replace("%", "")) || 0;
      return xirrB - xirrA;
    });

  const assetBreakdown: Record<string, AssetData> = {};
  let totalInvested = 0;
  let totalWithdrawn = 0;
  let totalCurrentValue = 0;

  if (portfolioData?.result) {
    portfolioData.result.forEach((folioGroup) => {
      if (folioGroup.folio) {
        folioGroup.folio.forEach((folioItem) => {
          if (folioItem.schemes) {
            folioItem.schemes.forEach((scheme) => {
              const assetType = scheme.assettype || "Other";
              const invested = parseNum(scheme.totpur) + parseNum(scheme.totdivr);
              const withdrawn = parseNum(scheme.totred) + parseNum(scheme.totdivp);
              const currentValue = parseNum(scheme.curval);

              if (!assetBreakdown[assetType]) {
                assetBreakdown[assetType] = {
                  invested: 0,
                  withdrawn: 0,
                  currentValue: 0,
                  holdings: [],
                };
              }

              assetBreakdown[assetType].invested += invested;
              assetBreakdown[assetType].withdrawn += withdrawn;
              assetBreakdown[assetType].currentValue += currentValue;
              assetBreakdown[assetType].holdings.push({
                schemeName: scheme.schemename,
                folio: folioItem.folio,
                invested,
                withdrawn,
                net: invested - withdrawn,
                currentValue,
              });

              totalInvested += invested;
              totalWithdrawn += withdrawn;
              totalCurrentValue += currentValue;
            });
          }
        });
      }
    });
  }

  const toggleExpand = (assetType: string) => {
    setExpandedAssets((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(assetType)) {
        newSet.delete(assetType);
      } else {
        newSet.add(assetType);
      }
      return newSet;
    });
  };

  if (xirrLoading) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading...</Text>
      </View>
    );
  }

  if (xirrError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <Text style={[styles.errorText, { color: theme.danger }]}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.md,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Card with Overall XIRR */}
      <LinearGradient
        colors={[theme.primary, '#0D6E8A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroContent}>
          <View style={styles.heroIconContainer}>
            <Feather name="trending-up" size={28} color="#fff" />
          </View>
          <View style={styles.heroTextContainer}>
            <Text style={styles.heroLabel}>Overall Portfolio XIRR</Text>
            <Text style={styles.heroValue}>{overallXirr}</Text>
            <Text style={styles.heroSubtext}>Annualized Returns</Text>
          </View>
        </View>
      </LinearGradient>

      {/* Asset-wise XIRR Cards */}
      <Text style={[styles.sectionTitle, { color: theme.text }]}>Asset Class Performance</Text>
      <View style={styles.assetCardsContainer}>
        {assetEntries.map(([assetName, xirrValue]) => {
          const isPositive = parseFloat(xirrValue) >= 0;
          const assetColor = getAssetColor(assetName);
          return (
            <View key={assetName} style={[styles.assetXirrCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <View style={[styles.assetColorBar, { backgroundColor: assetColor }]} />
              <View style={styles.assetXirrContent}>
                <Text style={[styles.assetXirrName, { color: theme.textSecondary }]} numberOfLines={1}>{assetName}</Text>
                <View style={styles.assetXirrRow}>
                  <Feather
                    name={isPositive ? "trending-up" : "trending-down"}
                    size={16}
                    color={isPositive ? theme.success : theme.danger}
                  />
                  <Text
                    style={[
                      styles.assetXirrValue,
                      { color: isPositive ? theme.success : theme.danger },
                    ]}
                  >
                    {xirrValue}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Portfolio Summary (Loads with Portfolio Data) */}
      {portfolioLoading ? (
        <View style={styles.detailsLoading}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={[styles.detailsLoadingText, { color: theme.textSecondary }]}>Loading investment details...</Text>
        </View>
      ) : totalCurrentValue > 0 ? (
        <>
          {/* Summary Stats */}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Investment Summary</Text>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: '#E8F5E9' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#C8E6C9' }]}>
                <Feather name="dollar-sign" size={18} color={theme.success} />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Current Value</Text>
              <Text style={[styles.statValue, { color: theme.success }]}>
                {formatIndianNumber(totalCurrentValue)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#E3F2FD' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#BBDEFB' }]}>
                <Feather name="arrow-up-circle" size={18} color="#1976D2" />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Invested</Text>
              <Text style={[styles.statValue, { color: '#1976D2' }]}>
                {formatIndianNumber(totalInvested)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#FFF3E0' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#FFE0B2' }]}>
                <Feather name="arrow-down-circle" size={18} color="#E65100" />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Withdrawn</Text>
              <Text style={[styles.statValue, { color: '#E65100' }]}>
                {formatIndianNumber(totalWithdrawn)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#E0F7FA' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#B2EBF2' }]}>
                <Feather name="target" size={18} color={theme.primary} />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Net Investment</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>
                {formatIndianNumber(totalInvested - totalWithdrawn)}
              </Text>
            </View>
          </View>

          {/* Detailed Breakdown */}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Detailed Breakdown</Text>
          {Object.entries(assetBreakdown)
            .sort((a, b) => b[1].currentValue - a[1].currentValue)
            .map(([assetType, data]) => {
              const isExpanded = expandedAssets.has(assetType);
              const allocation = totalCurrentValue > 0 
                ? ((data.currentValue / totalCurrentValue) * 100).toFixed(1) 
                : "0.0";
              const xirr = assetXirr[assetType] || "0%";
              const assetColor = getAssetColor(assetType);
              const isPositive = parseFloat(xirr) >= 0;

              return (
                <View key={assetType} style={[styles.breakdownCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <Pressable
                    style={styles.breakdownHeader}
                    onPress={() => toggleExpand(assetType)}
                  >
                    <View style={styles.breakdownLeft}>
                      <View style={[styles.assetDot, { backgroundColor: assetColor }]} />
                      <View>
                        <Text style={[styles.breakdownAssetName, { color: theme.text }]}>{assetType}</Text>
                        <Text style={[styles.breakdownAllocation, { color: theme.textSecondary }]}>{allocation}% of portfolio</Text>
                      </View>
                    </View>
                    <View style={styles.breakdownRight}>
                      <View style={[styles.xirrBadge, { backgroundColor: theme.backgroundSecondary }]}>
                        <Feather
                          name={isPositive ? "trending-up" : "trending-down"}
                          size={12}
                          color={isPositive ? theme.success : theme.danger}
                        />
                        <Text
                          style={[
                            styles.xirrBadgeText,
                            { color: isPositive ? theme.success : theme.danger },
                          ]}
                        >
                          {xirr}
                        </Text>
                      </View>
                      <Feather
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={theme.textSecondary}
                      />
                    </View>
                  </Pressable>

                  <View style={[styles.breakdownStats, { backgroundColor: theme.backgroundSecondary, borderTopColor: theme.border }]}>
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Invested</Text>
                      <Text style={[styles.breakdownStatValue, { color: theme.text }]}>
                        {formatIndianNumber(data.invested)}
                      </Text>
                    </View>
                    <View style={[styles.breakdownStatDivider, { backgroundColor: theme.border }]} />
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Withdrawn</Text>
                      <Text style={[styles.breakdownStatValue, { color: theme.text }]}>
                        {formatIndianNumber(data.withdrawn)}
                      </Text>
                    </View>
                    <View style={[styles.breakdownStatDivider, { backgroundColor: theme.border }]} />
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Net</Text>
                      <Text style={[styles.breakdownStatValue, { fontWeight: "700", color: theme.primary }]}>
                        {formatIndianNumber(data.invested - data.withdrawn)}
                      </Text>
                    </View>
                  </View>

                  {isExpanded && data.holdings.length > 0 ? (
                    <View style={[styles.holdingsContainer, { backgroundColor: theme.backgroundTertiary, borderTopColor: theme.border }]}>
                      {data.holdings.map((holding, idx) => (
                        <View
                          key={`${holding.folio}-${idx}`}
                          style={[
                            styles.holdingRow,
                            idx < data.holdings.length - 1 && [styles.holdingRowBorder, { borderBottomColor: theme.border }],
                          ]}
                        >
                          <Text style={[styles.holdingSchemeName, { color: theme.text }]} numberOfLines={2}>
                            {holding.schemeName}
                          </Text>
                          <View style={styles.holdingDetails}>
                            <View style={styles.holdingDetailItem}>
                              <Text style={[styles.holdingDetailLabel, { color: theme.textSecondary }]}>Invested</Text>
                              <Text style={[styles.holdingDetailValue, { color: theme.text }]}>
                                {formatIndianNumber(holding.invested)}
                              </Text>
                            </View>
                            <View style={styles.holdingDetailItem}>
                              <Text style={[styles.holdingDetailLabel, { color: theme.textSecondary }]}>Withdrawn</Text>
                              <Text style={[styles.holdingDetailValue, { color: theme.text }]}>
                                {formatIndianNumber(holding.withdrawn)}
                              </Text>
                            </View>
                            <View style={styles.holdingDetailItem}>
                              <Text style={[styles.holdingDetailLabel, { color: theme.textSecondary }]}>Net</Text>
                              <Text style={[styles.holdingDetailValue, { fontWeight: "600", color: theme.text }]}>
                                {formatIndianNumber(holding.net)}
                              </Text>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 14,
    textAlign: "center",
  },
  heroCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  heroTextContainer: {
    flex: 1,
  },
  heroLabel: {
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    marginBottom: 2,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: "700",
    color: "#fff",
  },
  heroSubtext: {
    fontSize: 12,
    color: "rgba(255,255,255,0.7)",
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
    marginTop: Spacing.sm,
  },
  assetCardsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  assetXirrCard: {
    width: "48%",
    marginHorizontal: "1%",
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    borderWidth: 1,
  },
  assetColorBar: {
    height: 4,
  },
  assetXirrContent: {
    padding: Spacing.md,
  },
  assetXirrName: {
    fontSize: 13,
    marginBottom: 4,
  },
  assetXirrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  assetXirrValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  detailsLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
  },
  detailsLoadingText: {
    fontSize: 13,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  statCard: {
    width: "48%",
    marginHorizontal: "1%",
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  statLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  breakdownCard: {
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  breakdownHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
  },
  breakdownLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  assetDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.sm,
  },
  breakdownAssetName: {
    fontSize: 15,
    fontWeight: "600",
  },
  breakdownAllocation: {
    fontSize: 12,
    marginTop: 1,
  },
  breakdownRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  xirrBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    gap: 4,
  },
  xirrBadgeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  breakdownStats: {
    flexDirection: "row",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
  },
  breakdownStatItem: {
    flex: 1,
    alignItems: "center",
  },
  breakdownStatDivider: {
    width: 1,
    marginVertical: 2,
  },
  breakdownStatLabel: {
    fontSize: 11,
    marginBottom: 2,
  },
  breakdownStatValue: {
    fontSize: 13,
    fontWeight: "500",
  },
  holdingsContainer: {
    padding: Spacing.md,
    borderTopWidth: 1,
  },
  holdingRow: {
    paddingVertical: Spacing.sm,
  },
  holdingRowBorder: {
    borderBottomWidth: 1,
  },
  holdingSchemeName: {
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  holdingDetails: {
    flexDirection: "row",
  },
  holdingDetailItem: {
    flex: 1,
  },
  holdingDetailLabel: {
    fontSize: 10,
  },
  holdingDetailValue: {
    fontSize: 12,
  },
});

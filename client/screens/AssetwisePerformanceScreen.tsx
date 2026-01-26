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
import { useQuery } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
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

export default function AssetwisePerformanceScreen() {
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

  // Fast query - XIRR data only (same as Asset-wise XIRR screen)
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

  // Slower query - Portfolio data for detailed breakdown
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

  // Process XIRR data
  const overallXirr = xirrData?.sinceInceptionCagr || "0%";
  const assetXirr = xirrData?.assets || {};
  const assetEntries = Object.entries(assetXirr)
    .filter(([_, value]) => value && value.trim() !== "")
    .sort((a, b) => {
      const xirrA = parseFloat(a[1].replace("%", "")) || 0;
      const xirrB = parseFloat(b[1].replace("%", "")) || 0;
      return xirrB - xirrA;
    });

  // Process portfolio data for detailed breakdown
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
      <View style={[styles.loadingContainer, { paddingTop: headerHeight + Spacing.xl }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (xirrError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl }]}>
        <Text style={styles.errorText}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.lg,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Asset-wise XIRR Table (Loads Fast) */}
      <View style={styles.tableCard}>
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeaderText, styles.assetCol]}>Asset Class</Text>
          <Text style={[styles.tableHeaderText, styles.xirrCol]}>XIRR % p.a.</Text>
        </View>
        {assetEntries.map(([assetName, xirrValue], index) => (
          <View
            key={assetName}
            style={[
              styles.tableRow,
              index < assetEntries.length - 1 && styles.tableRowBorder,
            ]}
          >
            <Text style={[styles.tableText, styles.assetCol]} numberOfLines={1}>
              {assetName}
            </Text>
            <Text
              style={[
                styles.tableText,
                styles.xirrCol,
                { color: parseFloat(xirrValue) >= 0 ? Colors.success : Colors.danger },
              ]}
            >
              {xirrValue}
            </Text>
          </View>
        ))}
        <View style={styles.overallRow}>
          <Text style={styles.overallLabel}>Overall XIRR</Text>
          <Text style={[styles.overallValue, { color: Colors.success }]}>
            {overallXirr}
          </Text>
        </View>
      </View>

      {/* Portfolio Summary (Loads with Portfolio Data) */}
      {portfolioLoading ? (
        <View style={styles.detailsLoading}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.detailsLoadingText}>Loading investment details...</Text>
        </View>
      ) : totalCurrentValue > 0 ? (
        <>
          {/* Summary Card */}
          <View style={styles.summaryCard}>
            <Text style={styles.sectionTitle}>Portfolio Summary</Text>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Current Value</Text>
                <Text style={styles.summaryValue}>
                  {formatIndianNumber(totalCurrentValue)}
                </Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Net Investment</Text>
                <Text style={[styles.summaryValue, { color: Colors.primary }]}>
                  {formatIndianNumber(totalInvested - totalWithdrawn)}
                </Text>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Invested</Text>
                <Text style={styles.summaryValueSmall}>
                  {formatIndianNumber(totalInvested)}
                </Text>
              </View>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Withdrawn</Text>
                <Text style={styles.summaryValueSmall}>
                  {formatIndianNumber(totalWithdrawn)}
                </Text>
              </View>
            </View>
          </View>

          {/* Detailed Breakdown */}
          <Text style={styles.sectionTitle}>Detailed Breakdown</Text>
          {Object.entries(assetBreakdown)
            .sort((a, b) => b[1].currentValue - a[1].currentValue)
            .map(([assetType, data]) => {
              const isExpanded = expandedAssets.has(assetType);
              const allocation = totalCurrentValue > 0 
                ? ((data.currentValue / totalCurrentValue) * 100).toFixed(2) 
                : "0.00";
              const xirr = assetXirr[assetType] || "0%";

              return (
                <View key={assetType} style={styles.assetCard}>
                  <Pressable
                    style={styles.assetHeader}
                    onPress={() => toggleExpand(assetType)}
                  >
                    <View style={styles.assetHeaderLeft}>
                      <Text style={styles.assetName}>{assetType}</Text>
                      <Text style={styles.assetAllocation}>({allocation}%)</Text>
                    </View>
                    <View style={styles.assetHeaderRight}>
                      <Text
                        style={[
                          styles.assetXirr,
                          { color: parseFloat(xirr) >= 0 ? Colors.success : Colors.danger },
                        ]}
                      >
                        {xirr}
                      </Text>
                      <Feather
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={Colors.textLight}
                      />
                    </View>
                  </Pressable>

                  <View style={styles.assetSummary}>
                    <View style={styles.assetSummaryItem}>
                      <Text style={styles.assetSummaryLabel}>Invested</Text>
                      <Text style={styles.assetSummaryValue}>
                        {formatIndianNumber(data.invested)}
                      </Text>
                    </View>
                    <View style={styles.assetSummaryItem}>
                      <Text style={styles.assetSummaryLabel}>Withdrawn</Text>
                      <Text style={styles.assetSummaryValue}>
                        {formatIndianNumber(data.withdrawn)}
                      </Text>
                    </View>
                    <View style={styles.assetSummaryItem}>
                      <Text style={styles.assetSummaryLabel}>Net</Text>
                      <Text style={[styles.assetSummaryValue, { fontWeight: "600" }]}>
                        {formatIndianNumber(data.invested - data.withdrawn)}
                      </Text>
                    </View>
                  </View>

                  {isExpanded && data.holdings.length > 0 ? (
                    <View style={styles.holdingsContainer}>
                      {data.holdings.map((holding, idx) => (
                        <View
                          key={`${holding.folio}-${idx}`}
                          style={[
                            styles.holdingRow,
                            idx < data.holdings.length - 1 && styles.holdingRowBorder,
                          ]}
                        >
                          <Text style={styles.holdingSchemeName} numberOfLines={2}>
                            {holding.schemeName}
                          </Text>
                          <View style={styles.holdingDetails}>
                            <View style={styles.holdingDetailItem}>
                              <Text style={styles.holdingDetailLabel}>Invested</Text>
                              <Text style={styles.holdingDetailValue}>
                                {formatIndianNumber(holding.invested)}
                              </Text>
                            </View>
                            <View style={styles.holdingDetailItem}>
                              <Text style={styles.holdingDetailLabel}>Withdrawn</Text>
                              <Text style={styles.holdingDetailValue}>
                                {formatIndianNumber(holding.withdrawn)}
                              </Text>
                            </View>
                            <View style={styles.holdingDetailItem}>
                              <Text style={styles.holdingDetailLabel}>Net</Text>
                              <Text style={[styles.holdingDetailValue, { fontWeight: "600" }]}>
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
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
    color: Colors.textLight,
  },
  errorContainer: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 14,
    color: Colors.danger,
    textAlign: "center",
  },
  tableCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tableHeader: {
    flexDirection: "row",
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: Spacing.xs,
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.textLight,
  },
  assetCol: {
    flex: 1,
  },
  xirrCol: {
    width: 80,
    textAlign: "right",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
    alignItems: "center",
  },
  tableRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tableText: {
    fontSize: 14,
    color: Colors.text,
  },
  overallRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Spacing.sm,
    marginTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.primaryLight,
    marginHorizontal: -Spacing.md,
    marginBottom: -Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    borderBottomLeftRadius: BorderRadius.lg,
    borderBottomRightRadius: BorderRadius.lg,
  },
  overallLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
  },
  overallValue: {
    fontSize: 16,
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
    color: Colors.textLight,
  },
  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: Spacing.md,
  },
  summaryRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
  },
  summaryItem: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 12,
    color: Colors.textLight,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "600",
    color: Colors.text,
  },
  summaryValueSmall: {
    fontSize: 14,
    color: Colors.text,
  },
  assetCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  assetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
    backgroundColor: Colors.primaryLight,
  },
  assetHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  assetName: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.primary,
  },
  assetAllocation: {
    fontSize: 13,
    color: Colors.textLight,
    marginLeft: Spacing.xs,
  },
  assetHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  assetXirr: {
    fontSize: 14,
    fontWeight: "600",
  },
  assetSummary: {
    flexDirection: "row",
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  assetSummaryItem: {
    flex: 1,
    alignItems: "center",
  },
  assetSummaryLabel: {
    fontSize: 11,
    color: Colors.textLight,
    marginBottom: 2,
  },
  assetSummaryValue: {
    fontSize: 14,
    color: Colors.text,
  },
  holdingsContainer: {
    padding: Spacing.md,
    backgroundColor: Colors.backgroundSecondary,
  },
  holdingRow: {
    paddingVertical: Spacing.sm,
  },
  holdingRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  holdingSchemeName: {
    fontSize: 12,
    color: Colors.text,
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
    color: Colors.textLight,
  },
  holdingDetailValue: {
    fontSize: 12,
    color: Colors.text,
  },
});

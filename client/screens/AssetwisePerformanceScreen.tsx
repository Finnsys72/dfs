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

interface Holding {
  schemeName: string;
  folio: string;
  invested: number;
  withdrawn: number;
  net: number;
  currentValue: number;
}

interface AssetPerformance {
  assetType: string;
  xirr: string;
  allocation: string;
  invested: number;
  withdrawn: number;
  net: number;
  currentValue: number;
  holdings: Holding[];
}

interface AssetwiseResponse {
  success: boolean;
  overallXirr: string;
  summary: {
    totalInvested: number;
    totalWithdrawn: number;
    totalNet: number;
    totalCurrentValue: number;
  };
  assetPerformance: AssetPerformance[];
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

export default function AssetwisePerformanceScreen() {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const [expandedAssets, setExpandedAssets] = useState<Set<string>>(new Set());

  const { data, isLoading, isError } = useQuery<AssetwiseResponse>({
    queryKey: ["/api/assetwise-performance", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/assetwise-performance", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);

      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) {
          url.searchParams.set("group_id", String(groupId));
        }
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }

      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch assetwise performance");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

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

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { paddingTop: headerHeight + Spacing.xl },
        ]}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (isError || !data?.success) {
    return (
      <View
        style={[
          styles.errorContainer,
          { paddingTop: headerHeight + Spacing.xl },
        ]}
      >
        <Text style={styles.errorText}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  const { summary, assetPerformance, overallXirr } = data;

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
      {/* Summary Card */}
      <View style={styles.summaryCard}>
        <Text style={styles.summaryTitle}>Portfolio Summary</Text>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Overall XIRR</Text>
            <Text style={[styles.summaryValue, { color: Colors.success }]}>
              {overallXirr}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Current Value</Text>
            <Text style={styles.summaryValue}>
              {formatIndianNumber(summary.totalCurrentValue)}
            </Text>
          </View>
        </View>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Invested</Text>
            <Text style={styles.summaryValue}>
              {formatIndianNumber(summary.totalInvested)}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Withdrawn</Text>
            <Text style={styles.summaryValue}>
              {formatIndianNumber(summary.totalWithdrawn)}
            </Text>
          </View>
        </View>
        <View style={styles.netRow}>
          <Text style={styles.netLabel}>Net Investment</Text>
          <Text style={styles.netValue}>
            {formatIndianNumber(summary.totalNet)}
          </Text>
        </View>
      </View>

      {/* Consolidated XIRR Table */}
      <View style={styles.tableCard}>
        <Text style={styles.sectionTitle}>Asset-wise XIRR</Text>
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHeaderText, styles.assetCol]}>Asset Class</Text>
          <Text style={[styles.tableHeaderText, styles.allocCol]}>Alloc %</Text>
          <Text style={[styles.tableHeaderText, styles.xirrCol]}>XIRR</Text>
        </View>
        {assetPerformance.map((asset, index) => (
          <View
            key={asset.assetType}
            style={[
              styles.tableRow,
              index < assetPerformance.length - 1 && styles.tableRowBorder,
            ]}
          >
            <Text style={[styles.tableText, styles.assetCol]} numberOfLines={1}>
              {asset.assetType}
            </Text>
            <Text style={[styles.tableText, styles.allocCol]}>
              {asset.allocation}
            </Text>
            <Text
              style={[
                styles.tableText,
                styles.xirrCol,
                {
                  color:
                    parseFloat(asset.xirr) >= 0
                      ? Colors.success
                      : Colors.danger,
                },
              ]}
            >
              {asset.xirr}
            </Text>
          </View>
        ))}
      </View>

      {/* Asset-wise Detailed Breakdown */}
      <Text style={styles.sectionTitle}>Detailed Breakdown</Text>
      {assetPerformance.map((asset) => {
        const isExpanded = expandedAssets.has(asset.assetType);
        return (
          <View key={asset.assetType} style={styles.assetCard}>
            <Pressable
              style={styles.assetHeader}
              onPress={() => toggleExpand(asset.assetType)}
            >
              <View style={styles.assetHeaderLeft}>
                <Text style={styles.assetName}>{asset.assetType}</Text>
                <Text style={styles.assetAllocation}>({asset.allocation})</Text>
              </View>
              <View style={styles.assetHeaderRight}>
                <Text
                  style={[
                    styles.assetXirr,
                    {
                      color:
                        parseFloat(asset.xirr) >= 0
                          ? Colors.success
                          : Colors.danger,
                    },
                  ]}
                >
                  {asset.xirr}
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
                  {formatIndianNumber(asset.invested)}
                </Text>
              </View>
              <View style={styles.assetSummaryItem}>
                <Text style={styles.assetSummaryLabel}>Withdrawn</Text>
                <Text style={styles.assetSummaryValue}>
                  {formatIndianNumber(asset.withdrawn)}
                </Text>
              </View>
              <View style={styles.assetSummaryItem}>
                <Text style={styles.assetSummaryLabel}>Net</Text>
                <Text style={[styles.assetSummaryValue, { fontWeight: "600" }]}>
                  {formatIndianNumber(asset.net)}
                </Text>
              </View>
            </View>

            {isExpanded && asset.holdings.length > 0 ? (
              <View style={styles.holdingsContainer}>
                {asset.holdings.map((holding, idx) => (
                  <View
                    key={`${holding.folio}-${idx}`}
                    style={[
                      styles.holdingRow,
                      idx < asset.holdings.length - 1 && styles.holdingRowBorder,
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
                        <Text
                          style={[
                            styles.holdingDetailValue,
                            { fontWeight: "600" },
                          ]}
                        >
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
  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryTitle: {
    fontSize: 16,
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
    fontSize: 16,
    fontWeight: "600",
    color: Colors.text,
  },
  netRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    marginTop: Spacing.sm,
  },
  netLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
  },
  netValue: {
    fontSize: 18,
    fontWeight: "700",
    color: Colors.primary,
  },
  tableCard: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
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
  allocCol: {
    width: 60,
    textAlign: "right",
  },
  xirrCol: {
    width: 70,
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
    fontSize: 13,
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

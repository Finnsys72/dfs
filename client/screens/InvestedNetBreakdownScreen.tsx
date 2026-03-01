import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type LedgerResponse = {
  success: boolean;
  summary: {
    totalPurchase: number;
    totalCurrentValue: number;
    totalDividendReinvested: number;
    totalDividendPaid: number;
    totalRedemption: number;
    totalDtpIn: number;
    totalDtpOut: number;
    investedNet: number;
    folioCount: number;
  };
};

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

export default function InvestedNetBreakdownScreen() {
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();

  const { data, isLoading, isError } = useQuery<LedgerResponse>({
    queryKey: ['/api/ledger', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/ledger", baseUrl);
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
        throw new Error("Failed to fetch data");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 24 hours
  });

  const summary = data?.summary;

  const addedFigures = [
    { label: "Purchase", value: summary?.totalPurchase || 0 },
    { label: "Dividend Reinvested", value: summary?.totalDividendReinvested || 0 },
  ];

  const deductedFigures = [
    { label: "Redemption", value: summary?.totalRedemption || 0 },
    { label: "Dividend Paid", value: summary?.totalDividendPaid || 0 },
  ];

  const investedNet = summary?.investedNet || 0;
  const currentValue = summary?.totalCurrentValue || 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[styles.content, { paddingTop: Spacing.lg }]}
    >
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.errorContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <ThemedText style={[styles.errorText, { color: theme.danger }]}>
            Unable to load data. Please try again.
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.tableCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <View style={[styles.tableHeader, { borderBottomColor: theme.border }]}>
            <ThemedText style={[styles.headerLabel, { color: theme.text }]}>
              Particulars
            </ThemedText>
            <ThemedText style={[styles.headerValue, { color: theme.text }]}>
              Amount
            </ThemedText>
          </View>

          <View style={styles.sectionHeader}>
            <ThemedText style={[styles.sectionTitle, { color: theme.success }]}>
              Added
            </ThemedText>
          </View>

          {addedFigures.map((item, index) => (
            <View 
              key={index} 
              style={[styles.tableRow, { borderBottomColor: theme.border }]}
            >
              <ThemedText style={[styles.rowLabel, { color: theme.text }]}>
                {item.label}
              </ThemedText>
              <ThemedText style={[styles.rowValue, { color: theme.success }]}>
                {formatCurrency(item.value)}
              </ThemedText>
            </View>
          ))}

          <View style={styles.sectionHeader}>
            <ThemedText style={[styles.sectionTitle, { color: theme.danger }]}>
              Deducted
            </ThemedText>
          </View>

          {deductedFigures.map((item, index) => (
            <View 
              key={index} 
              style={[styles.tableRow, { borderBottomColor: theme.border }]}
            >
              <ThemedText style={[styles.rowLabel, { color: theme.text }]}>
                {item.label}
              </ThemedText>
              <ThemedText style={[styles.rowValue, { color: theme.danger }]}>
                -{formatCurrency(item.value)}
              </ThemedText>
            </View>
          ))}

          <View style={[styles.netRow, { borderTopColor: theme.border, backgroundColor: theme.backgroundSecondary }]}>
            <ThemedText style={[styles.netLabel, { color: theme.text }]}>
              Invested (Net)
            </ThemedText>
            <ThemedText style={[styles.netValue, { color: theme.primary }]}>
              {formatCurrency(investedNet)}
            </ThemedText>
          </View>

          <View style={[styles.summaryRow, { borderTopColor: theme.border, backgroundColor: theme.cardBackground }]}>
            <ThemedText style={[styles.summaryLabel, { color: theme.text }]}>
              Current Value
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: currentValue >= investedNet ? theme.success : theme.danger }]}>
              {formatCurrency(currentValue)}
            </ThemedText>
          </View>
        </View>
      )}

      <View style={[styles.noteContainer, { backgroundColor: '#FFF9E6', borderColor: '#E5A525' }]}>
        <ThemedText style={styles.noteText}>
          {"\u{1F60A}"} Imp : Whenever you see Invested (Net) value as negative, that means you have already pulled out total principal value from your portfolio.{"\n\n"}Happiest Moment for an Investor : NET INVESTED is negative and CURRENT VALUE is Positive {"\u{1F389}"}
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
    paddingBottom: Spacing.xl,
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
  errorContainer: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
  },
  errorText: {
    ...Typography.body,
  },
  tableCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 2,
  },
  headerLabel: {
    ...Typography.body,
    fontWeight: "700",
  },
  headerValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  sectionHeader: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.small,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
  },
  rowLabel: {
    ...Typography.body,
  },
  rowValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  netRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    borderTopWidth: 2,
  },
  netLabel: {
    ...Typography.h4,
    fontWeight: "700",
  },
  netValue: {
    ...Typography.h4,
    fontWeight: "700",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderTopWidth: 1,
  },
  summaryLabel: {
    ...Typography.body,
    fontWeight: "600",
  },
  summaryValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  noteContainer: {
    marginTop: Spacing.lg,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  noteText: {
    ...Typography.caption,
    lineHeight: 20,
    color: '#6B5A00',
  },
});

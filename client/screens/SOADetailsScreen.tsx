import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Share, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useRoute } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type Transaction = {
  txndate: string;
  txnnature: string;
  amount: string;
  units: string;
  rate: string;
  balunits?: string;
};

type SOAData = {
  success: boolean;
  folio: string;
  schemeName?: string;
  transactions: Transaction[];
  balunits?: string;
  latestnav?: string;
  latestnavdate?: string;
  costValue?: string;
  currentValue?: string;
};

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatAmount(value: number): string {
  const absValue = Math.abs(value);
  if (absValue >= 10000000) {
    return `${(absValue / 10000000).toFixed(2)} Cr`;
  } else if (absValue >= 100000) {
    return `${(absValue / 100000).toFixed(2)} L`;
  } else if (absValue >= 1000) {
    return `${(absValue / 1000).toFixed(2)} K`;
  }
  return absValue.toFixed(2);
}

export default function SOADetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const route = useRoute<any>();
  const { folio, schemeName, costValue: passedCostValue, currentValue: passedCurrentValue } = route.params || {};

  const { data, isLoading, isError } = useQuery<SOAData>({
    queryKey: ['/api/soa', user?.usr, folio],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || !folio) {
        throw new Error("Missing credentials or folio");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/soa", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("folio", folio);
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch SOA");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd && !!folio,
  });

  const handleShare = async () => {
    try {
      const transactions = data?.transactions || [];
      let shareText = `DURGA FINANCIAL SERVICES\n`;
      shareText += `Mutual Fund Distributor | AMFI Registered\n`;
      shareText += `Contact: +91 98765 43210 | info@durgafinancial.com\n\n`;
      shareText += `Statement of Account for Folio #: ${folio}\n`;
      if (schemeName) shareText += `Scheme: ${schemeName}\n`;
      shareText += `\nDate | Trx Type | Trx Amt(Rs) | Units | Unit Bal\n`;
      shareText += `${'─'.repeat(50)}\n`;
      
      transactions.forEach((txn) => {
        const amount = parseNumber(txn.amount);
        const units = parseNumber(txn.units);
        const balUnits = parseNumber(txn.balunits);
        shareText += `${txn.txndate} | ${txn.txnnature} | ₹${formatAmount(amount)} | ${units.toFixed(3)} | ${balUnits.toFixed(3)}\n`;
      });
      
      shareText += `\n${'─'.repeat(50)}\n`;
      const costVal = parseNumber(passedCostValue || data?.costValue);
      const currVal = parseNumber(passedCurrentValue || data?.currentValue);
      const nav = parseNumber(data?.latestnav);
      shareText += `Cost Value: ₹${formatAmount(costVal)} | Current Value: ₹${formatAmount(currVal)} | Latest NAV: ₹${nav.toFixed(2)}\n\n`;
      shareText += `Disclaimer: This is a computer generated Statement and may have any discrepancy by virtue of delayed data transfer or any technical glitch. You are requested to verify this SOA with your actual transactions and report us for any discrepancy immediately.`;

      await Share.share({
        message: shareText,
        title: `SOA - Folio ${folio}`,
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  const transactions = data?.transactions || [];
  const costVal = parseNumber(passedCostValue || data?.costValue);
  const currVal = parseNumber(passedCurrentValue || data?.currentValue);
  const latestNav = parseNumber(data?.latestnav);

  const isPositiveTransaction = (txn: Transaction): boolean => {
    const nature = txn.txnnature?.toUpperCase() || '';
    return nature.includes('PURCHASE') || 
           nature.includes('SWITCH_IN') || 
           nature.includes('SWITCH-IN') ||
           nature.includes('DIV_REINVEST') ||
           nature.includes('DIVIDEND REINVEST');
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.sm,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
    >
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading statement...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load statement
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.statementCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          {/* Company Header */}
          <View style={[styles.companyHeader, { borderBottomColor: theme.border }]}>
            <Image
              source={require("../../assets/images/company-logo.png")}
              style={styles.companyLogo}
              resizeMode="contain"
            />
            <View style={styles.companyInfo}>
              <ThemedText style={[styles.companyName, { color: theme.primary }]}>
                Durga Financial Services
              </ThemedText>
              <ThemedText style={[styles.companyDetails, { color: theme.textSecondary }]}>
                Mutual Fund Distributor | AMFI Registered
              </ThemedText>
              <ThemedText style={[styles.companyDetails, { color: theme.textSecondary }]}>
                +91 98765 43210 | info@durgafinancial.com
              </ThemedText>
            </View>
          </View>

          {/* Title Row */}
          <View style={styles.titleSection}>
            <ThemedText style={[styles.soaTitle, { color: theme.text }]}>
              Statement of Account for Folio #: {folio}
            </ThemedText>
            {schemeName ? (
              <ThemedText style={[styles.schemeName, { color: theme.textSecondary }]} numberOfLines={2}>
                {schemeName}
              </ThemedText>
            ) : null}
            <Pressable 
              onPress={handleShare}
              style={({ pressed }) => [
                styles.shareButton, 
                { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }
              ]}
            >
              <Feather name="share-2" size={16} color="#fff" />
              <ThemedText style={styles.shareButtonText}>Share / Download</ThemedText>
            </Pressable>
          </View>

          {/* Table Header */}
          <View style={[styles.tableHeader, { backgroundColor: theme.primary }]}>
            <ThemedText style={[styles.tableHeaderCell, styles.dateCol]}>Date</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.typeCol]}>Trx Type</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.amtCol]}>Trx Amt(Rs)</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.unitsCol]}>Units</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.balCol]}>Unit Bal</ThemedText>
          </View>

          {/* Transaction Rows */}
          {transactions.length === 0 ? (
            <View style={styles.noTransactions}>
              <ThemedText style={[styles.noTransactionsText, { color: theme.textSecondary }]}>
                No transactions found
              </ThemedText>
            </View>
          ) : (
            transactions.map((txn, index) => {
              const amount = parseNumber(txn.amount);
              const units = parseNumber(txn.units);
              const balUnits = parseNumber(txn.balunits);
              const isPositive = isPositiveTransaction(txn);
              const rowBg = index % 2 === 0 ? theme.cardBackground : `${theme.border}40`;

              return (
                <View
                  key={`${txn.txndate}-${index}`}
                  style={[styles.tableRow, { backgroundColor: rowBg }]}
                >
                  <ThemedText style={[styles.tableCell, styles.dateCol, { color: theme.text }]}>
                    {txn.txndate}
                  </ThemedText>
                  <ThemedText 
                    style={[styles.tableCell, styles.typeCol, { color: isPositive ? theme.success : theme.danger }]}
                    numberOfLines={1}
                  >
                    {txn.txnnature}
                  </ThemedText>
                  <ThemedText style={[styles.tableCell, styles.amtCol, { color: isPositive ? theme.success : theme.danger }]}>
                    {isPositive ? '+' : '-'}₹{formatAmount(amount)}
                  </ThemedText>
                  <ThemedText style={[styles.tableCell, styles.unitsCol, { color: isPositive ? theme.success : theme.danger }]}>
                    {isPositive ? '+' : '-'}{units.toFixed(3)}
                  </ThemedText>
                  <ThemedText style={[styles.tableCell, styles.balCol, { color: theme.text }]}>
                    {balUnits.toFixed(3)}
                  </ThemedText>
                </View>
              );
            })
          )}

          {/* Summary Row */}
          <View style={[styles.summarySection, { backgroundColor: `${theme.primary}10`, borderTopColor: theme.border }]}>
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Cost Value
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                ₹{formatAmount(costVal)}
              </ThemedText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Current Value
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: currVal >= costVal ? theme.success : theme.danger }]}>
                ₹{formatAmount(currVal)}
              </ThemedText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Latest NAV
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                ₹{latestNav.toFixed(2)}
              </ThemedText>
            </View>
          </View>

          {/* Disclaimer */}
          <View style={[styles.disclaimerSection, { borderTopColor: theme.border }]}>
            <ThemedText style={[styles.disclaimerTitle, { color: theme.textSecondary }]}>
              Disclaimer:
            </ThemedText>
            <ThemedText style={[styles.disclaimerText, { color: theme.textSecondary }]}>
              This is a computer generated Statement and may have any discrepancy by virtue of delayed data transfer or any technical glitch. You are requested to verify this SOA with your actual transactions and report us for any discrepancy immediately.
            </ThemedText>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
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
  statementCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    overflow: "hidden",
  },
  companyHeader: {
    flexDirection: "column",
    padding: Spacing.md,
    borderBottomWidth: 1,
    alignItems: "center",
    gap: Spacing.sm,
  },
  companyLogo: {
    width: 100,
    height: 60,
  },
  companyInfo: {
    alignItems: "center",
  },
  companyName: {
    fontSize: 14,
    fontWeight: "700",
  },
  companyDetails: {
    fontSize: 11,
    marginTop: 2,
  },
  titleSection: {
    padding: Spacing.md,
    alignItems: "center",
    gap: Spacing.sm,
  },
  soaTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  schemeName: {
    fontSize: 12,
    textAlign: "center",
  },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.xs,
  },
  shareButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 13,
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  tableHeaderCell: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 0.5,
    borderBottomColor: "#E2E8F0",
  },
  tableCell: {
    fontSize: 10,
    textAlign: "center",
  },
  dateCol: {
    width: "18%",
  },
  typeCol: {
    width: "25%",
  },
  amtCol: {
    width: "22%",
  },
  unitsCol: {
    width: "17%",
  },
  balCol: {
    width: "18%",
  },
  noTransactions: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  noTransactionsText: {
    fontSize: 13,
  },
  summarySection: {
    flexDirection: "row",
    padding: Spacing.md,
    borderTopWidth: 1,
    alignItems: "center",
  },
  summaryItem: {
    flex: 1,
    alignItems: "center",
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: "#CBD5E1",
  },
  summaryLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  disclaimerSection: {
    padding: Spacing.md,
    borderTopWidth: 1,
  },
  disclaimerTitle: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 4,
  },
  disclaimerText: {
    fontSize: 10,
    lineHeight: 14,
  },
});

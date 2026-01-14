import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Share, Platform } from "react-native";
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
  return `${prefix}₹${absValue.toFixed(2)}`;
}

export default function SOADetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const route = useRoute<any>();
  const { folio, schemeName } = route.params || {};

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
      let shareText = `Statement of Account\nFolio: ${folio}\n`;
      if (schemeName) shareText += `Scheme: ${schemeName}\n`;
      shareText += `\nTransactions:\n`;
      
      transactions.forEach((txn) => {
        shareText += `${txn.txndate} | ${txn.txnnature} | ${formatCurrency(parseNumber(txn.amount))} | ${parseNumber(txn.units).toFixed(3)} units @ ₹${parseNumber(txn.rate).toFixed(2)}\n`;
      });
      
      if (data?.balunits) {
        shareText += `\nBalance Units: ${parseNumber(data.balunits).toFixed(3)}`;
      }
      if (data?.latestnav) {
        shareText += `\nLatest NAV: ₹${parseNumber(data.latestnav).toFixed(2)} (${data.latestnavdate || ''})`;
      }

      await Share.share({
        message: shareText,
        title: `SOA - Folio ${folio}`,
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  const transactions = data?.transactions || [];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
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
        <>
          <View style={[styles.headerCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <ThemedText style={[styles.folioLabel, { color: theme.textSecondary }]}>
                  Folio Number
                </ThemedText>
                <ThemedText style={[styles.folioNumber, { color: theme.primary }]}>
                  {folio}
                </ThemedText>
                {schemeName ? (
                  <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                    {schemeName}
                  </ThemedText>
                ) : null}
              </View>
              <Pressable 
                onPress={handleShare}
                style={({ pressed }) => [
                  styles.shareButton, 
                  { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }
                ]}
              >
                <Feather name="share-2" size={18} color="#fff" />
                <ThemedText style={styles.shareButtonText}>Share</ThemedText>
              </Pressable>
            </View>
            
            {data?.balunits ? (
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                    Balance Units
                  </ThemedText>
                  <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                    {parseNumber(data.balunits).toFixed(3)}
                  </ThemedText>
                </View>
                {data.latestnav ? (
                  <View style={styles.summaryItem}>
                    <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                      Latest NAV
                    </ThemedText>
                    <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                      ₹{parseNumber(data.latestnav).toFixed(2)}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>

          <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
            Transaction History
          </ThemedText>

          {transactions.length === 0 ? (
            <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Feather name="file-text" size={48} color={theme.textTertiary} />
              <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
                No transactions found
              </ThemedText>
            </View>
          ) : (
            transactions.map((txn, index) => {
              const amount = parseNumber(txn.amount);
              const isCredit = txn.txnnature?.toUpperCase().includes('PURCHASE') || 
                               txn.txnnature?.toUpperCase().includes('SWITCH_IN') ||
                               txn.txnnature?.toUpperCase().includes('DIV_REINVEST');
              
              return (
                <View
                  key={`${txn.txndate}-${index}`}
                  style={[styles.txnCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
                >
                  <View style={styles.txnHeader}>
                    <ThemedText style={[styles.txnDate, { color: theme.text }]}>
                      {txn.txndate}
                    </ThemedText>
                    <View style={[
                      styles.txnBadge, 
                      { backgroundColor: isCredit ? `${theme.success}20` : `${theme.danger}20` }
                    ]}>
                      <ThemedText style={[
                        styles.txnBadgeText, 
                        { color: isCredit ? theme.success : theme.danger }
                      ]}>
                        {txn.txnnature}
                      </ThemedText>
                    </View>
                  </View>
                  
                  <View style={styles.txnDetails}>
                    <View style={styles.txnDetailItem}>
                      <ThemedText style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>
                        Amount
                      </ThemedText>
                      <ThemedText style={[styles.txnDetailValue, { color: isCredit ? theme.success : theme.danger }]}>
                        {isCredit ? '+' : '-'}{formatCurrency(Math.abs(amount))}
                      </ThemedText>
                    </View>
                    <View style={styles.txnDetailItem}>
                      <ThemedText style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>
                        Units
                      </ThemedText>
                      <ThemedText style={[styles.txnDetailValue, { color: theme.text }]}>
                        {parseNumber(txn.units).toFixed(3)}
                      </ThemedText>
                    </View>
                    <View style={styles.txnDetailItem}>
                      <ThemedText style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>
                        NAV
                      </ThemedText>
                      <ThemedText style={[styles.txnDetailValue, { color: theme.text }]}>
                        ₹{parseNumber(txn.rate).toFixed(2)}
                      </ThemedText>
                    </View>
                  </View>
                </View>
              );
            })
          )}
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
  headerCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  folioLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  folioNumber: {
    ...Typography.h2,
    fontWeight: "700",
  },
  schemeName: {
    ...Typography.body,
    marginTop: Spacing.xs,
  },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  shareButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.xl,
    marginTop: Spacing.sm,
  },
  summaryItem: {
    flex: 1,
  },
  summaryLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  summaryValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  sectionTitle: {
    ...Typography.h3,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  txnCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  txnHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  txnDate: {
    ...Typography.body,
    fontWeight: "600",
  },
  txnBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  txnBadgeText: {
    ...Typography.caption,
    fontWeight: "500",
  },
  txnDetails: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  txnDetailItem: {
    alignItems: "center",
    flex: 1,
  },
  txnDetailLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  txnDetailValue: {
    ...Typography.body,
    fontWeight: "600",
  },
});

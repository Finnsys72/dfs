import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type LedgerEntry = {
  date?: string;
  schemename?: string;
  amc_name?: string;
  folio?: string;
  trxntype?: string;
  amount?: string;
  units?: string;
  nav?: string;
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

export default function InvestmentLedgerScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();

  const { data, isLoading, isError } = useQuery<{ ledger: LedgerEntry[], totalInvested: number }>({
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
        throw new Error("Failed to fetch investment ledger");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
  });

  const ledger = data?.ledger || [];
  const totalInvested = data?.totalInvested || 0;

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
      <View style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
          Total Cost
        </ThemedText>
        <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
          {formatCurrency(totalInvested)}
        </ThemedText>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading investment ledger...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load investment ledger
          </ThemedText>
        </View>
      ) : ledger.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="file-text" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No transactions found
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Your investment transactions will appear here.
          </ThemedText>
        </View>
      ) : (
        ledger.map((entry, index) => {
          const amount = parseNumber(entry.amount);
          const isPurchase = entry.trxntype?.toLowerCase().includes('pur') || 
                            entry.trxntype?.toLowerCase().includes('sip') ||
                            amount > 0;
          
          return (
            <View
              key={`${entry.folio}-${entry.date}-${index}`}
              style={[styles.ledgerCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            >
              <View style={styles.ledgerHeader}>
                <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                  {entry.schemename}
                </ThemedText>
                <View style={[
                  styles.typeBadge, 
                  { backgroundColor: isPurchase ? theme.success + '20' : theme.danger + '20' }
                ]}>
                  <ThemedText style={[
                    styles.typeBadgeText, 
                    { color: isPurchase ? theme.success : theme.danger }
                  ]}>
                    {entry.trxntype || (isPurchase ? 'Purchase' : 'Redemption')}
                  </ThemedText>
                </View>
              </View>
              
              <ThemedText style={[styles.amcName, { color: theme.textSecondary }]}>
                {entry.amc_name}
              </ThemedText>
              
              <View style={styles.ledgerRow}>
                <ThemedText style={[styles.ledgerLabel, { color: theme.textSecondary }]}>
                  {entry.date}
                </ThemedText>
                <ThemedText style={[styles.ledgerLabel, { color: theme.textSecondary }]}>
                  Folio: {entry.folio}
                </ThemedText>
              </View>
              
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              
              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Amount
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: isPurchase ? theme.success : theme.danger }]}>
                    {isPurchase ? '+' : ''}{formatCurrency(amount)}
                  </ThemedText>
                </View>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Units
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {entry.units || '-'}
                  </ThemedText>
                </View>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    NAV
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {entry.nav || '-'}
                  </ThemedText>
                </View>
              </View>
            </View>
          );
        })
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
  summaryCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    alignItems: "center",
  },
  summaryLabel: {
    ...Typography.small,
    marginBottom: Spacing.xs,
  },
  summaryValue: {
    ...Typography.hero,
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
  ledgerCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.sm,
  },
  ledgerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  schemeName: {
    ...Typography.body,
    fontWeight: "600",
    flex: 1,
  },
  typeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  typeBadgeText: {
    ...Typography.small,
    fontWeight: "600",
  },
  amcName: {
    ...Typography.small,
  },
  ledgerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  ledgerLabel: {
    ...Typography.small,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.xs,
  },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  metricItem: {
    alignItems: "center",
    flex: 1,
  },
  metricLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  metricValue: {
    ...Typography.body,
    fontWeight: "700",
  },
});

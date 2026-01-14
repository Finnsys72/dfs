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

type Scheme = {
  folio?: string;
  actualfolio?: string;
  assettype?: string;
  schemetype?: string;
  invname?: string;
  schemename?: string;
  schemeid?: string;
  amc_id?: string;
  sip?: string;
  stp?: string;
  swp?: string;
  pur?: string;
  sin?: string;
  days?: string;
  red?: string;
  sout?: string;
  divr?: string;
  divp?: string;
  cval?: string;
  abs?: string;
};

type FolioData = {
  folio: string;
  totinvest: string;
  totcval: string;
  totdivr: string;
  totred: string;
  totdivp: string;
  totdtpi: string;
  totdtpo: string;
  investedNet: number;
  schemes: Scheme[];
};

type LedgerResponse = {
  success: boolean;
  folios: FolioData[];
  summary: {
    totalPurchase: number;
    totalCurrentValue: number;
    totalDividendReinvested: number;
    totalDividendPaid: number;
    totalRedemption: number;
    investedNet: number;
    folioCount: number;
  };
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
    return `${prefix}₹${(absValue / 10000000).toFixed(3)} Cr`;
  } else if (absValue >= 100000) {
    return `${prefix}₹${(absValue / 100000).toFixed(3)} L`;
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
        throw new Error("Failed to fetch investment ledger");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
  });

  const folios = data?.folios || [];
  const summary = data?.summary;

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
          Invested (Net)
        </ThemedText>
        <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
          {formatCurrency(summary?.investedNet || 0)}
        </ThemedText>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryItemLabel, { color: theme.textSecondary }]}>
              Current Value
            </ThemedText>
            <ThemedText style={[styles.summaryItemValue, { color: theme.success }]}>
              {formatCurrency(summary?.totalCurrentValue || 0)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryItemLabel, { color: theme.textSecondary }]}>
              Folios
            </ThemedText>
            <ThemedText style={[styles.summaryItemValue, { color: theme.text }]}>
              {summary?.folioCount || 0}
            </ThemedText>
          </View>
        </View>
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
      ) : folios.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="file-text" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No investments found
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Your investment details will appear here.
          </ThemedText>
        </View>
      ) : (
        folios.map((folio, folioIndex) => (
          <View
            key={`folio-${folio.folio}-${folioIndex}`}
            style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
          >
            <View style={styles.folioHeader}>
              <View style={styles.folioTitleRow}>
                <Feather name="folder" size={18} color={theme.primary} />
                <ThemedText style={[styles.folioNumber, { color: theme.primary }]}>
                  Folio: {folio.folio}
                </ThemedText>
              </View>
              <View style={styles.folioTotals}>
                <ThemedText style={[styles.folioTotalLabel, { color: theme.textSecondary }]}>
                  Invested: {formatCurrency(parseNumber(folio.totinvest))}
                </ThemedText>
                <ThemedText style={[styles.folioTotalLabel, { color: theme.success }]}>
                  Value: {formatCurrency(parseNumber(folio.totcval))}
                </ThemedText>
              </View>
            </View>
            
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            
            {folio.schemes.map((scheme, schemeIndex) => {
              const purVal = parseNumber(scheme.pur);
              const cvalVal = parseNumber(scheme.cval);
              const gain = cvalVal - purVal;
              const isPositive = gain >= 0;
              
              return (
                <View
                  key={`scheme-${scheme.schemeid}-${schemeIndex}`}
                  style={[
                    styles.schemeItem,
                    schemeIndex < folio.schemes.length - 1 && styles.schemeItemBorder,
                    { borderBottomColor: theme.border }
                  ]}
                >
                  <View style={styles.schemeHeader}>
                    <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                      {scheme.schemename}
                    </ThemedText>
                    <View style={[styles.assetBadge, { backgroundColor: theme.backgroundSecondary }]}>
                      <ThemedText style={[styles.assetBadgeText, { color: theme.textSecondary }]}>
                        {scheme.assettype}
                      </ThemedText>
                    </View>
                  </View>
                  
                  <ThemedText style={[styles.schemeType, { color: theme.textSecondary }]}>
                    {scheme.schemetype}
                  </ThemedText>
                  
                  <View style={styles.schemeMetrics}>
                    <View style={styles.metricItem}>
                      <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                        Purchase
                      </ThemedText>
                      <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                        {formatCurrency(purVal)}
                      </ThemedText>
                    </View>
                    <View style={styles.metricItem}>
                      <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                        Current
                      </ThemedText>
                      <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                        {formatCurrency(cvalVal)}
                      </ThemedText>
                    </View>
                    <View style={styles.metricItem}>
                      <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                        Gain/Loss
                      </ThemedText>
                      <ThemedText style={[styles.metricValue, { color: isPositive ? theme.success : theme.danger }]}>
                        {isPositive ? '+' : ''}{formatCurrency(gain)}
                      </ThemedText>
                    </View>
                    <View style={styles.metricItem}>
                      <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                        Abs %
                      </ThemedText>
                      <ThemedText style={[styles.metricValue, { color: isPositive ? theme.success : theme.danger }]}>
                        {scheme.abs || '-'}
                      </ThemedText>
                    </View>
                  </View>
                  
                  <View style={styles.schemeFlags}>
                    <ThemedText style={[styles.flagText, { color: theme.textSecondary }]}>
                      Days: {scheme.days || '-'}
                    </ThemedText>
                    {scheme.sip === 'true' ? (
                      <View style={[styles.flagBadge, { backgroundColor: theme.primary + '20' }]}>
                        <ThemedText style={[styles.flagBadgeText, { color: theme.primary }]}>SIP</ThemedText>
                      </View>
                    ) : null}
                    {scheme.swp === 'true' ? (
                      <View style={[styles.flagBadge, { backgroundColor: theme.accent + '20' }]}>
                        <ThemedText style={[styles.flagBadgeText, { color: theme.accent }]}>SWP</ThemedText>
                      </View>
                    ) : null}
                    {scheme.stp === 'true' ? (
                      <View style={[styles.flagBadge, { backgroundColor: theme.textSecondary + '20' }]}>
                        <ThemedText style={[styles.flagBadgeText, { color: theme.textSecondary }]}>STP</ThemedText>
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        ))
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
    gap: Spacing.md,
  },
  summaryLabel: {
    ...Typography.small,
  },
  summaryValue: {
    ...Typography.hero,
    fontWeight: "700",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginTop: Spacing.sm,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  summaryItem: {
    alignItems: "center",
  },
  summaryItemLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  summaryItemValue: {
    ...Typography.h4,
    fontWeight: "600",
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
  folioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
  },
  folioHeader: {
    gap: Spacing.sm,
  },
  folioTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  folioNumber: {
    ...Typography.h4,
    fontWeight: "700",
  },
  folioTotals: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  folioTotalLabel: {
    ...Typography.small,
  },
  divider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  schemeItem: {
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  schemeItemBorder: {
    borderBottomWidth: 1,
  },
  schemeHeader: {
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
  assetBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  assetBadgeText: {
    ...Typography.caption,
    fontWeight: "500",
  },
  schemeType: {
    ...Typography.small,
  },
  schemeMetrics: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.xs,
  },
  metricItem: {
    alignItems: "center",
    flex: 1,
  },
  metricLabel: {
    ...Typography.caption,
    marginBottom: 2,
  },
  metricValue: {
    ...Typography.small,
    fontWeight: "700",
  },
  schemeFlags: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  flagText: {
    ...Typography.caption,
  },
  flagBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  flagBadgeText: {
    ...Typography.caption,
    fontWeight: "600",
  },
});

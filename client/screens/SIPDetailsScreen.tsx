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

type Holding = {
  folio?: string;
  schemename?: string;
  amc_name?: string;
  assettype?: string;
  schemetype?: string;
  pur?: string;
  cval?: string;
  pl?: string;
  abs?: string;
  xirr?: string;
  balunits?: number;
  currnav?: string;
  sip?: string;
  swp?: string;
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

export default function SIPDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();

  const { data, isLoading, isError } = useQuery<{ holdings: Holding[] }>({
    queryKey: ['/api/portfolio', user?.usr, selectedMemberId, groupId, 'sip'],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio", baseUrl);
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
        throw new Error("Failed to fetch portfolio");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
  });

  const allHoldings = data?.holdings || [];
  const sipHoldings = allHoldings.filter((h) => {
    const sipVal = h.sip?.toLowerCase();
    return sipVal === 'y' || sipVal === 'yes' || sipVal === '1' || sipVal === 'true';
  });

  const totalSipValue = sipHoldings.reduce((sum, h) => sum + parseNumber(h.cval), 0);
  const totalSipGain = sipHoldings.reduce((sum, h) => sum + parseNumber(h.pl), 0);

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
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Total SIP Value
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
              {formatCurrency(totalSipValue)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Total Gain/Loss
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: totalSipGain >= 0 ? theme.success : theme.danger }]}>
              {formatCurrency(totalSipGain)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              SIP Folios
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
              {sipHoldings.length}
            </ThemedText>
          </View>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading SIP folios...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load SIP folios
          </ThemedText>
        </View>
      ) : sipHoldings.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="repeat" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No SIP folios found
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Start a SIP to see your systematic investments here.
          </ThemedText>
        </View>
      ) : (
        sipHoldings.map((holding, index) => {
          const currentValue = parseNumber(holding.cval);
          const pl = parseNumber(holding.pl);
          const isPositive = pl >= 0;
          
          return (
            <View
              key={`${holding.folio}-${index}`}
              style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            >
              <View style={styles.folioHeader}>
                <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                  {holding.schemename}
                </ThemedText>
                <View style={[styles.sipBadge, { backgroundColor: theme.primary }]}>
                  <ThemedText style={[styles.sipBadgeText, { color: '#FFFFFF' }]}>
                    SIP
                  </ThemedText>
                </View>
              </View>
              
              <ThemedText style={[styles.amcName, { color: theme.textSecondary }]}>
                {holding.amc_name}
              </ThemedText>
              
              <View style={styles.folioRow}>
                <ThemedText style={[styles.folioLabel, { color: theme.textSecondary }]}>
                  Folio: {holding.folio}
                </ThemedText>
                <ThemedText style={[styles.folioLabel, { color: theme.textSecondary }]}>
                  {holding.schemetype}
                </ThemedText>
              </View>
              
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              
              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Current Value
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {formatCurrency(currentValue)}
                  </ThemedText>
                </View>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Gain/Loss
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: isPositive ? theme.success : theme.danger }]}>
                    {formatCurrency(pl)}
                  </ThemedText>
                </View>
                <View style={styles.metricItem}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    XIRR
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {holding.xirr || '-'}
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
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryItem: {
    alignItems: "center",
    flex: 1,
  },
  summaryLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  summaryValue: {
    ...Typography.h4,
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
  folioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.sm,
  },
  folioHeader: {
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
  sipBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  sipBadgeText: {
    ...Typography.small,
    fontWeight: "600",
  },
  amcName: {
    ...Typography.small,
  },
  folioRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  folioLabel: {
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

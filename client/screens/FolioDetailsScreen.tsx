import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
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

export default function FolioDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const navigation = useNavigation<any>();

  const { data, isLoading, isError } = useQuery<{ holdings: Holding[] }>({
    queryKey: ['/api/portfolio', user?.usr, selectedMemberId, groupId, 'folios'],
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

  const holdings = data?.holdings || [];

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
            Loading folios...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load folios
          </ThemedText>
        </View>
      ) : holdings.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="folder" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No folios found
          </ThemedText>
        </View>
      ) : (
        holdings.map((holding, index) => {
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
                <View style={[styles.assetBadge, { backgroundColor: theme.backgroundSecondary }]}>
                  <ThemedText style={[styles.assetBadgeText, { color: theme.textSecondary }]}>
                    {holding.assettype || 'Other'}
                  </ThemedText>
                </View>
              </View>
              
              <View style={styles.folioRow}>
                <Pressable onPress={() => navigation.navigate('SOADetails', { 
                    folio: holding.folio, 
                    schemeName: holding.schemename,
                    costValue: holding.pur,
                    currentValue: holding.cval
                  })}>
                  <ThemedText style={[styles.folioLabel, { color: theme.primary, textDecorationLine: 'underline' }]}>
                    Folio: {holding.folio}
                  </ThemedText>
                </Pressable>
                <ThemedText style={[styles.folioLabel, { color: theme.textSecondary }]}>
                  {holding.schemetype}
                </ThemedText>
              </View>
              
              <View style={[styles.divider, { backgroundColor: theme.border }]} />
              
              <View style={styles.metricsRow}>
                <View style={styles.metricItemHalf}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Cost Value
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {formatCurrency(parseNumber(holding.pur))}
                  </ThemedText>
                </View>
                <View style={styles.metricItemHalf}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Current Value
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: theme.text }]}>
                    {formatCurrency(currentValue)}
                  </ThemedText>
                </View>
              </View>
              <View style={styles.metricsRow}>
                <View style={styles.metricItemHalf}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    Gain/Loss
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: isPositive ? theme.success : theme.danger }]}>
                    {formatCurrency(pl)}
                  </ThemedText>
                </View>
                <View style={styles.metricItemHalf}>
                  <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                    CAGR (Since Starting)
                  </ThemedText>
                  <ThemedText style={[styles.metricValue, { color: parseNumber(holding.xirr) >= 0 ? theme.success : theme.danger }]}>
                    {holding.xirr || '-'}
                  </ThemedText>
                </View>
              </View>
              
              <View style={styles.actionButtonsRow}>
                <Pressable 
                  style={({ pressed }) => [
                    styles.actionButton, 
                    { backgroundColor: theme.success, opacity: pressed ? 0.8 : 1 }
                  ]}
                >
                  <Feather name="plus-circle" size={14} color="#fff" />
                  <ThemedText style={styles.actionButtonText}>Buy</ThemedText>
                </Pressable>
                <Pressable 
                  style={({ pressed }) => [
                    styles.actionButton, 
                    { backgroundColor: theme.danger, opacity: pressed ? 0.8 : 1 }
                  ]}
                >
                  <Feather name="minus-circle" size={14} color="#fff" />
                  <ThemedText style={styles.actionButtonText}>Sell</ThemedText>
                </Pressable>
                <Pressable 
                  style={({ pressed }) => [
                    styles.actionButton, 
                    { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }
                  ]}
                >
                  <Feather name="repeat" size={14} color="#fff" />
                  <ThemedText style={styles.actionButtonText}>Switch</ThemedText>
                </Pressable>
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
  folioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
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
  assetBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  assetBadgeText: {
    ...Typography.small,
    fontWeight: "500",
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
    marginBottom: Spacing.sm,
  },
  metricItemHalf: {
    alignItems: "center",
    width: "48%",
  },
  metricLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  metricValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  actionButtonsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  actionButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 13,
  },
});

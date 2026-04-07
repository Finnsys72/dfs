import React, { useState, useMemo, useLayoutEffect } from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, TextInput, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/lib/format-currency";

type HoldingData = {
  folio?: string;
  actualfolio?: string;
  assettype?: string;
  schemetype?: string;
  invname?: string;
  schemename?: string;
  schemeid?: string;
  amc_id?: string;
  amc_name?: string;
  pur?: string | number;
  cval?: string | number;
  pl?: string | number;
  xirr?: string;
  cagr?: string;
  sip?: string | boolean;
  swp?: string | boolean;
  balunits?: string | number;
  currnav?: string | number;
  days?: number;
  stdt?: string;
};

const CHART_COLORS = ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#6366F1'];

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function isTruthy(val: any): boolean {
  if (val === true || val === "true" || val === "1" || val === 1 || val === "Y" || val === "Yes") return true;
  return false;
}

function HorizontalBarChart({ data, title }: { data: { name: string; value: number; color: string }[]; title: string }) {
  const { theme } = useTheme();
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return null;

  const sortedData = [...data].sort((a, b) => b.value - a.value).slice(0, 5);

  return (
    <View style={styles.barChartContainer}>
      <ThemedText style={[styles.chartTitle, { color: theme.text }]}>{title}</ThemedText>
      <View style={styles.barsContainer}>
        {sortedData.map((item, index) => {
          const percentage = (item.value / total) * 100;
          return (
            <View key={index} style={styles.barRow}>
              <View style={styles.barLabelRow}>
                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                <ThemedText style={[styles.barLabel, { color: theme.text }]} numberOfLines={1}>
                  {item.name}
                </ThemedText>
                <ThemedText style={[styles.barPercentage, { color: theme.textSecondary }]}>
                  {percentage.toFixed(0)}%
                </ThemedText>
              </View>
              <View style={[styles.barTrack, { backgroundColor: theme.backgroundSecondary }]}>
                <View
                  style={[
                    styles.barFill,
                    { backgroundColor: item.color, width: `${percentage}%` }
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function FilterPill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      style={[
        styles.filterPill,
        {
          backgroundColor: selected ? theme.primary : theme.backgroundSecondary,
          borderColor: selected ? theme.primary : theme.border,
        }
      ]}
      onPress={onPress}
    >
      <ThemedText style={[styles.filterPillText, { color: selected ? '#FFFFFF' : theme.text }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function SWPCard({ holding, onFolioPress }: { holding: HoldingData; onFolioPress: () => void }) {
  const { theme } = useTheme();
  const navigation = useNavigation<any>();
  const currentValue = parseNumber(holding.cval);
  const purchaseCost = parseNumber(holding.pur);
  const profitLoss = parseNumber(holding.pl);
  const isProfitable = profitLoss >= 0;
  const balUnits = parseNumber(holding.balunits);
  const nav = parseNumber(holding.currnav);

  const handleSchemePress = async () => {
    try {
      const schemeUrl = new URL("/api/screener/finnsys-scheme-by-name", getApiUrl());
      schemeUrl.searchParams.set("schemeName", holding.schemename || "");
      const schemeResponse = await fetch(schemeUrl.toString());
      const schemeData = await schemeResponse.json();
      if (schemeData.success && schemeData.data?.schmId) {
        navigation.navigate('SchemeDetails', { schmId: schemeData.data.schmId });
      }
    } catch (error) {
      console.error("Error fetching scheme details:", error);
    }
  };

  return (
    <View style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.folioHeader}>
        <Pressable onPress={handleSchemePress} style={styles.schemeNamePressable}>
          <ThemedText style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>
            {holding.schemename}
          </ThemedText>
        </Pressable>
        <View style={[styles.statusBadge, { backgroundColor: '#E5A52520' }]}>
          <ThemedText style={[styles.statusBadgeText, { color: '#E5A525' }]}>
            SWP
          </ThemedText>
        </View>
      </View>

      <View style={styles.tagRow}>
        <View style={[styles.tag, { backgroundColor: theme.primary + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.primary }]}>
            {holding.assettype || '-'}
          </ThemedText>
        </View>
        <View style={[styles.tag, { backgroundColor: theme.accent + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.accent }]}>
            {holding.schemetype || '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Folio</ThemedText>
          <Pressable onPress={onFolioPress}>
            <ThemedText style={[styles.detailValueLink, { color: theme.primary }]}>
              {holding.folio}
            </ThemedText>
          </Pressable>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Current Value</ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text, fontWeight: '700' }]}>
            {formatCurrency(currentValue)}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Purchase Cost</ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {formatCurrency(purchaseCost)}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Gain/Loss</ThemedText>
          <ThemedText style={[styles.detailValue, { color: isProfitable ? theme.success : theme.danger }]}>
            {isProfitable ? '+' : ''}{formatCurrency(profitLoss)}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Balance Units</ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {balUnits > 0 ? balUnits.toFixed(3) : '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>NAV</ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {nav > 0 ? `\u20B9${nav.toFixed(4)}` : '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>XIRR</ThemedText>
          <ThemedText style={[styles.detailValue, { color: parseNumber(holding.xirr) >= 0 ? theme.success : theme.danger }]}>
            {holding.xirr || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>CAGR</ThemedText>
          <ThemedText style={[styles.detailValue, { color: parseNumber(holding.cagr) >= 0 ? theme.success : theme.danger }]}>
            {holding.cagr || '-'}
          </ThemedText>
        </View>
      </View>

      {holding.invname ? (
        <View style={[styles.investorRow, { borderTopColor: theme.border }]}>
          <Feather name="user" size={12} color={theme.textSecondary} />
          <ThemedText style={[styles.investorName, { color: theme.textSecondary }]} numberOfLines={1}>
            {holding.invname}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

export default function SWPDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation<any>();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId, isGroupHead, selectedMemberName } = useFamily();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAMC, setSelectedAMC] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const isConsolidatedView = selectedMemberId === 0 || selectedMemberId === "0";

  const { data, isLoading, isError } = useQuery<{ success: boolean; holdings: HoldingData[] }>({
    queryKey: ['/api/portfolio', user?.usr, selectedMemberId, groupId],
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
        throw new Error("Failed to fetch portfolio data");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000,
  });

  const swpHoldings = useMemo(() => {
    if (!data?.holdings) return [];
    return data.holdings.filter(h => isTruthy(h.swp));
  }, [data?.holdings]);

  useLayoutEffect(() => {
    const today = new Date();
    const dateStr = today.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const memberDisplay = selectedMemberName || '';
    navigation.setOptions({
      headerTitle: `SWP Report (${swpHoldings.length})`,
      headerRight: () => (
        <View style={{ alignItems: 'flex-end', marginRight: 12, maxWidth: 140 }}>
          <ThemedText style={{ fontSize: 11, color: '#666', fontWeight: '500' }} numberOfLines={1}>
            {memberDisplay}
          </ThemedText>
          <ThemedText style={{ fontSize: 10, color: '#999' }}>
            as on {dateStr}
          </ThemedText>
        </View>
      ),
    });
  }, [navigation, swpHoldings.length, selectedMemberName]);

  const uniqueAMCs = useMemo(() => {
    const amcs = [...new Set(swpHoldings.map(s => s.amc_name).filter(Boolean))];
    return amcs.sort();
  }, [swpHoldings]);

  const uniqueNames = useMemo(() => {
    const names = [...new Set(swpHoldings.map(s => s.invname).filter(Boolean))];
    return names.sort();
  }, [swpHoldings]);

  const filteredData = useMemo(() => {
    return swpHoldings.filter(h => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesSearch =
          h.schemename?.toLowerCase().includes(query) ||
          h.folio?.toLowerCase().includes(query) ||
          h.amc_name?.toLowerCase().includes(query);
        if (!matchesSearch) return false;
      }
      if (selectedAMC && h.amc_name !== selectedAMC) return false;
      if (selectedName && h.invname !== selectedName) return false;
      return true;
    });
  }, [swpHoldings, searchQuery, selectedAMC, selectedName]);

  const assetAllocationData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(h => {
      const type = h.assettype || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(h.cval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[index % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const schemeTypeData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(h => {
      const type = h.schemetype || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(h.cval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[(index + 2) % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const totalSWPValue = filteredData.reduce((sum, h) => sum + parseNumber(h.cval), 0);
  const totalPurchaseCost = filteredData.reduce((sum, h) => sum + parseNumber(h.pur), 0);
  const totalGainLoss = filteredData.reduce((sum, h) => sum + parseNumber(h.pl), 0);

  const handleFolioPress = (holding: HoldingData) => {
    navigation.navigate('SOADetails', {
      folio: holding.actualfolio || holding.folio,
      schemeName: holding.schemename,
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl + 20,
        },
      ]}
      showsVerticalScrollIndicator={true}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      bounces={true}
    >
      <View style={[styles.investorHeader, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Feather name="user" size={18} color={theme.primary} />
        <ThemedText style={[styles.investorHeaderText, { color: theme.text }]}>
          {selectedMemberName}
        </ThemedText>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <Feather name="search" size={18} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search schemes, folios..."
          placeholderTextColor={theme.textTertiary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 ? (
          <Pressable onPress={() => setSearchQuery('')}>
            <Feather name="x" size={18} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {isConsolidatedView && isGroupHead && uniqueNames.length > 1 ? (
        <View style={styles.filterSection}>
          <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>
            Filter by Member
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            <FilterPill
              label="All"
              selected={selectedName === null}
              onPress={() => setSelectedName(null)}
            />
            {uniqueNames.map((name) => (
              <FilterPill
                key={name}
                label={name || ''}
                selected={selectedName === name}
                onPress={() => setSelectedName(selectedName === name ? null : name!)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {uniqueAMCs.length > 1 ? (
        <View style={styles.filterSection}>
          <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>
            Filter by AMC
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            <FilterPill
              label="All"
              selected={selectedAMC === null}
              onPress={() => setSelectedAMC(null)}
            />
            {uniqueAMCs.map((amc) => (
              <FilterPill
                key={amc}
                label={amc || ''}
                selected={selectedAMC === amc}
                onPress={() => setSelectedAMC(selectedAMC === amc ? null : amc!)}
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading SWP data...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.errorContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={24} color={theme.danger} />
          <ThemedText style={[styles.errorText, { color: theme.danger }]}>
            Unable to load SWP data. Please try again.
          </ThemedText>
        </View>
      ) : filteredData.length === 0 ? (
        <View style={[styles.emptyContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="inbox" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No SWP folios found
          </ThemedText>
        </View>
      ) : (
        <>
          <View style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Total Value</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                  {formatCurrency(totalSWPValue)}
                </ThemedText>
              </View>
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Folios</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: theme.primary }]}>
                  {filteredData.length}
                </ThemedText>
              </View>
            </View>
            <View style={styles.summaryRow}>
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Purchase Cost</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                  {formatCurrency(totalPurchaseCost)}
                </ThemedText>
              </View>
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Total Gain/Loss</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: totalGainLoss >= 0 ? theme.success : theme.danger }]}>
                  {totalGainLoss >= 0 ? '+' : ''}{formatCurrency(totalGainLoss)}
                </ThemedText>
              </View>
            </View>
          </View>

          {assetAllocationData.length > 1 ? (
            <HorizontalBarChart data={assetAllocationData} title="Asset Allocation" />
          ) : null}

          {schemeTypeData.length > 1 ? (
            <HorizontalBarChart data={schemeTypeData} title="Scheme Type Allocation" />
          ) : null}

          {filteredData.map((holding, index) => (
            <SWPCard
              key={`${holding.folio}-${holding.schemeid}-${index}`}
              holding={holding}
              onFolioPress={() => handleFolioPress(holding)}
            />
          ))}
        </>
      )}

      {filteredData.length > 0 ? (
        <View style={[styles.reportFooterNote, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="info" size={14} color={theme.textSecondary} style={{ marginTop: 2 }} />
          <ThemedText style={[styles.reportFooterText, { color: theme.textSecondary }]}>
            If you have restructured / changed anything in your SWP amount or Date, then exact data change will reflect in next month's report view. Meanwhile you can connect your RM if you find any discrepancy in the report.
          </ThemedText>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  investorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  investorHeaderText: {
    ...Typography.body,
    fontWeight: '600',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 4,
  },
  filterSection: {
    marginBottom: Spacing.md,
  },
  filterLabel: {
    ...Typography.small,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    marginRight: Spacing.xs,
  },
  filterPillText: {
    ...Typography.small,
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Spacing['3xl'],
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
  },
  errorContainer: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.md,
  },
  errorText: {
    ...Typography.body,
    textAlign: 'center',
  },
  emptyContainer: {
    padding: Spacing['3xl'],
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyText: {
    ...Typography.body,
  },
  summaryCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryItem: {
    flex: 1,
    gap: 2,
  },
  summaryLabel: {
    ...Typography.small,
    fontWeight: '500',
  },
  summaryValue: {
    ...Typography.body,
    fontWeight: '700',
  },
  barChartContainer: {
    marginBottom: Spacing.lg,
  },
  chartTitle: {
    ...Typography.body,
    fontWeight: '700',
    marginBottom: Spacing.sm,
  },
  barsContainer: {
    gap: Spacing.sm,
  },
  barRow: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  barLabel: {
    ...Typography.small,
    flex: 1,
  },
  barPercentage: {
    ...Typography.small,
    fontWeight: '600',
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  folioCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  folioHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  schemeNamePressable: {
    flex: 1,
  },
  schemeName: {
    ...Typography.body,
    fontWeight: '700',
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  statusBadgeText: {
    ...Typography.small,
    fontWeight: '700',
    fontSize: 11,
  },
  tagRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  tag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  detailsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  detailItem: {
    flex: 1,
    gap: 2,
  },
  detailLabel: {
    ...Typography.small,
    fontSize: 11,
  },
  detailValue: {
    ...Typography.body,
    fontSize: 13,
    fontWeight: '500',
  },
  detailValueLink: {
    ...Typography.body,
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  investorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    marginTop: Spacing.xs,
  },
  investorName: {
    ...Typography.small,
    fontSize: 11,
  },
  reportFooterNote: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    marginTop: 8,
    marginBottom: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  reportFooterText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    fontStyle: "italic",
  },
});

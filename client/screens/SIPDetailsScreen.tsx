import React, { useState, useMemo, useEffect, useLayoutEffect } from "react";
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

type SIPData = {
  invname?: string;
  amc_id?: string;
  amc?: string;
  scheme_id?: string;
  scheme_name?: string;
  folio?: string;
  actualfolio?: string;
  asset_type?: string;
  scheme_type?: string;
  status?: string;
  bank_ac_no?: string;
  bank_name?: string;
  start_date?: string;
  debit_day?: string;
  installment?: string;
  tot_inst?: string;
  balunits?: string;
  currval?: string;
  xirr?: string;
};

const CHART_COLORS = ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#6366F1'];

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

function SIPCard({ sip, onFolioPress }: { sip: SIPData; onFolioPress: () => void }) {
  const { theme } = useTheme();
  const currentValue = parseNumber(sip.currval);
  const xirrValue = parseNumber(sip.xirr);
  const isPositiveXirr = xirrValue >= 0;
  const installmentAmount = parseNumber(sip.installment);

  return (
    <View style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.folioHeader}>
        <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
          {sip.scheme_name}
        </ThemedText>
        <View style={[
          styles.statusBadge, 
          { backgroundColor: sip.status === 'Active' ? theme.success + '20' : theme.textTertiary + '20' }
        ]}>
          <ThemedText style={[
            styles.statusBadgeText, 
            { color: sip.status === 'Active' ? theme.success : theme.textTertiary }
          ]}>
            {sip.status}
          </ThemedText>
        </View>
      </View>
      
      <View style={styles.tagRow}>
        <View style={[styles.tag, { backgroundColor: theme.primary + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.primary }]}>
            {sip.asset_type}
          </ThemedText>
        </View>
        <View style={[styles.tag, { backgroundColor: theme.accent + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.accent }]}>
            {sip.scheme_type}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Folio
          </ThemedText>
          <Pressable onPress={onFolioPress}>
            <ThemedText style={[styles.detailValueLink, { color: theme.primary }]}>
              {sip.folio}
            </ThemedText>
          </Pressable>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            SIP Amount
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.success }]}>
            {formatCurrency(installmentAmount)}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Start Date
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.start_date || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Debit Day
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.debit_day || '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Bank
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>
            {sip.bank_name || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Account
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.bank_ac_no ? `xxxxxx${sip.bank_ac_no.slice(-4)}` : '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Total Installments
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.tot_inst || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Balance Units
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {parseNumber(sip.balunits).toFixed(2)}
          </ThemedText>
        </View>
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
            XIRR
          </ThemedText>
          <ThemedText style={[styles.metricValue, { color: isPositiveXirr ? theme.success : theme.danger }]}>
            {sip.xirr || '-'}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

export default function SIPDetailsScreen() {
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

  const { data, isLoading, isError } = useQuery<{ sipData: SIPData[], stpData: any[] }>({
    queryKey: ['/api/sip', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/sip", baseUrl);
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
        throw new Error("Failed to fetch SIP data");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

  const sipData = data?.sipData || [];

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: `SIP Report (${sipData.length})`,
    });
  }, [navigation, sipData.length]);

  const uniqueAMCs = useMemo(() => {
    const amcs = [...new Set(sipData.map(s => s.amc).filter(Boolean))];
    return amcs.sort();
  }, [sipData]);

  const uniqueNames = useMemo(() => {
    const names = [...new Set(sipData.map(s => s.invname).filter(Boolean))];
    return names.sort();
  }, [sipData]);

  const filteredData = useMemo(() => {
    return sipData.filter(sip => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesSearch = 
          sip.scheme_name?.toLowerCase().includes(query) ||
          sip.folio?.toLowerCase().includes(query) ||
          sip.bank_name?.toLowerCase().includes(query);
        if (!matchesSearch) return false;
      }
      if (selectedAMC && sip.amc !== selectedAMC) return false;
      if (selectedName && sip.invname !== selectedName) return false;
      return true;
    });
  }, [sipData, searchQuery, selectedAMC, selectedName]);

  const assetAllocationData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(sip => {
      const type = sip.asset_type || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(sip.currval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[index % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const schemeTypeData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(sip => {
      const type = sip.scheme_type || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(sip.currval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[(index + 2) % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const activeSIPs = filteredData.filter(s => s.status === 'Active');
  const totalSipValue = filteredData.reduce((sum, s) => sum + parseNumber(s.currval), 0);
  const totalMonthlyAmount = activeSIPs.reduce((sum, s) => sum + parseNumber(s.installment), 0);

  const handleFolioPress = (sip: SIPData) => {
    navigation.navigate('SOADetails', {
      folio: sip.actualfolio || sip.folio,
      schemeName: sip.scheme_name,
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
              Monthly SIP
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.primary }]}>
              {formatCurrency(totalMonthlyAmount)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Active SIPs
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.success }]}>
              {activeSIPs.length}
            </ThemedText>
          </View>
        </View>
      </View>

      {filteredData.length > 0 ? (
        <View style={[styles.chartsSection, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <HorizontalBarChart data={assetAllocationData} title="Asset Allocation" />
          <View style={[styles.chartDivider, { backgroundColor: theme.border }]} />
          <HorizontalBarChart data={schemeTypeData} title="Scheme Types" />
        </View>
      ) : null}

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
      ) : filteredData.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="repeat" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            {sipData.length === 0 ? 'No SIP folios found' : 'No matching SIPs'}
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            {sipData.length === 0 
              ? 'Start a SIP to see your systematic investments here.'
              : 'Try adjusting your search or filters.'}
          </ThemedText>
        </View>
      ) : (
        filteredData.map((sip, index) => (
          <SIPCard 
            key={`${sip.folio}-${index}`} 
            sip={sip} 
            onFolioPress={() => handleFolioPress(sip)}
          />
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
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 4,
  },
  filterSection: {
    gap: Spacing.xs,
  },
  filterLabel: {
    ...Typography.caption,
    marginLeft: Spacing.xs,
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
    borderWidth: 1,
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
  investorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  investorHeaderText: {
    ...Typography.body,
    fontWeight: '600',
  },
  chartsSection: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.md,
  },
  chartDivider: {
    height: 1,
  },
  barChartContainer: {
    gap: Spacing.sm,
  },
  chartTitle: {
    ...Typography.small,
    fontWeight: '600',
    marginBottom: Spacing.xs,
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
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...Typography.caption,
    maxWidth: 100,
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
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  statusBadgeText: {
    ...Typography.small,
    fontWeight: "600",
  },
  tagRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  tag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  tagText: {
    ...Typography.caption,
    fontWeight: '500',
  },
  detailsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  detailItem: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.caption,
    marginBottom: 2,
  },
  detailValue: {
    ...Typography.body,
    fontWeight: "500",
  },
  detailValueLink: {
    ...Typography.body,
    fontWeight: "600",
    textDecorationLine: 'underline',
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

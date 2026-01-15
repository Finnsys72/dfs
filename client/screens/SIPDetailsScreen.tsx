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

function SIPCard({ sip }: { sip: SIPData }) {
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
      
      <ThemedText style={[styles.amcName, { color: theme.textSecondary }]}>
        {sip.amc}
      </ThemedText>

      {sip.invname ? (
        <View style={styles.investorRow}>
          <Feather name="user" size={12} color={theme.textSecondary} />
          <ThemedText style={[styles.investorName, { color: theme.textSecondary }]}>
            {sip.invname}
          </ThemedText>
        </View>
      ) : null}
      
      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Folio
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.folio}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Type
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.scheme_type}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            SIP Amount
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.primary }]}>
            {formatCurrency(installmentAmount)}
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
            Start Date
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.start_date || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Total Installments
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.tot_inst || '-'}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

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
            ****{sip.bank_ac_no ? sip.bank_ac_no.slice(-4) : '-'}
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
            Units
          </ThemedText>
          <ThemedText style={[styles.metricValue, { color: theme.text }]}>
            {parseNumber(sip.balunits).toFixed(2)}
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
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();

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
  const activeSIPs = sipData.filter(s => s.status === 'Active');
  const totalSipValue = sipData.reduce((sum, s) => sum + parseNumber(s.currval), 0);
  const totalMonthlyAmount = activeSIPs.reduce((sum, s) => sum + parseNumber(s.installment), 0);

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
      ) : sipData.length === 0 ? (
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
        sipData.map((sip, index) => (
          <SIPCard key={`${sip.folio}-${index}`} sip={sip} />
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
    ...Typography.h3,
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
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  statusBadgeText: {
    ...Typography.small,
    fontWeight: "600",
  },
  amcName: {
    ...Typography.small,
  },
  investorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  investorName: {
    ...Typography.small,
    fontStyle: "italic",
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

import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";

interface TradingAccount {
  arn: string;
  gatewayName: string;
  brokerCode: string;
  applicationId: string;
  euin: string;
  subBrokerArn: string;
  memberCode: string;
  iinList: string;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  if (!value || value === "") return null;
  return (
    <View style={styles.detailRow}>
      <ThemedText style={[styles.detailLabel, { color: "#64748B" }]}>{label}</ThemedText>
      <ThemedText style={[styles.detailValue, { color: theme.text }]}>{value}</ThemedText>
    </View>
  );
}

function AccountCard({ account, index }: { account: TradingAccount; index: number }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: "#E2E8F0" }]}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconBg, { backgroundColor: "#0A4D6810" }]}>
          <Feather name="briefcase" size={20} color="#0A4D68" />
        </View>
        <View style={{ flex: 1 }}>
          <ThemedText style={[styles.gatewayName, { color: theme.text }]}>
            {account.gatewayName || "Trading Account"}
          </ThemedText>
          <ThemedText style={[styles.arnText, { color: "#64748B" }]}>
            ARN: {account.arn}
          </ThemedText>
        </View>
        <View style={[styles.badge, { backgroundColor: "#22C55E15" }]}>
          <ThemedText style={{ fontSize: 11, fontWeight: "600", color: "#22C55E" }}>Active</ThemedText>
        </View>
      </View>

      <View style={styles.divider} />

      <DetailRow label="Broker Code" value={account.brokerCode} />
      <DetailRow label="Application ID" value={account.applicationId} />
      <DetailRow label="EUIN" value={account.euin} />
      <DetailRow label="Member Code" value={account.memberCode} />
      {account.subBrokerArn ? <DetailRow label="Sub-Broker ARN" value={account.subBrokerArn} /> : null}

      <View style={styles.divider} />

      <View style={styles.iinSection}>
        <View style={styles.iinHeader}>
          <Feather name="list" size={16} color="#0A4D68" />
          <ThemedText style={[styles.iinTitle, { color: theme.text }]}>Investor IIN(s)</ThemedText>
        </View>
        {account.iinList && account.iinList.trim() !== "" ? (
          account.iinList.split(",").map((iin, i) => (
            <View key={i} style={[styles.iinChip, { backgroundColor: "#0A4D6808" }]}>
              <Feather name="user" size={14} color="#0A4D68" />
              <ThemedText style={[styles.iinChipText, { color: theme.text }]}>{iin.trim()}</ThemedText>
            </View>
          ))
        ) : (
          <ThemedText style={{ fontSize: 13, color: "#94A3B8", fontStyle: "italic" }}>
            No IIN linked
          </ThemedText>
        )}
      </View>
    </View>
  );
}

export default function TradingAccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();

  const tradingUrl = `/api/trading-accounts?usr=${encodeURIComponent(user?.username || "")}&pwd=${encodeURIComponent(user?.password || "")}`;

  const { data, isLoading, error } = useQuery<{ success: boolean; accounts: TradingAccount[] }>({
    queryKey: [tradingUrl],
    enabled: !!user?.username && !!user?.password,
    staleTime: 30 * 60 * 1000,
  });

  const accounts = data?.accounts || [];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.md,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.md,
      }}
    >
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#0A4D68" />
          <ThemedText style={{ marginTop: 12, color: "#64748B" }}>Loading trading accounts...</ThemedText>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <Feather name="alert-circle" size={40} color="#E63946" />
          <ThemedText style={{ marginTop: 12, color: "#E63946", textAlign: "center" }}>
            Failed to load trading accounts
          </ThemedText>
        </View>
      ) : accounts.length === 0 ? (
        <View style={styles.centerContainer}>
          <Feather name="briefcase" size={40} color="#64748B" />
          <ThemedText style={{ marginTop: 12, color: "#64748B", textAlign: "center" }}>
            No trading accounts found
          </ThemedText>
        </View>
      ) : (
        accounts.map((account, index) => (
          <AccountCard key={`${account.arn}-${index}`} account={account} index={index} />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
  },
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  iconBg: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  gatewayName: {
    fontSize: 16,
    fontWeight: "700",
  },
  arnText: {
    fontSize: 13,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 12,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  detailLabel: {
    fontSize: 13,
    flex: 1,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
    textAlign: "right",
  },
  iinSection: {
    marginTop: 4,
  },
  iinHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  iinTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  iinChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  iinChipText: {
    fontSize: 14,
    fontWeight: "500",
  },
});

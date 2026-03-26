import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";

interface IINItem {
  invId: string;
  invName: string;
  pan: string;
  iin: string;
  iinTag: string;
  isActive: boolean;
}

interface TradingAccount {
  arn: string;
  gatewayName: string;
  iins: IINItem[];
}

export default function TradingAccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, isGroupHead } = useFamily();

  const shouldPassInvid = !isGroupHead || (isGroupHead && selectedMemberId !== null);
  const invid = shouldPassInvid ? (selectedMemberId || user?.invid || "") : "";
  const tradingUrl = `/api/trading-accounts?usr=${encodeURIComponent(user?.usr || "")}&pwd=${encodeURIComponent(user?.pwd || "")}${invid ? `&invid=${encodeURIComponent(invid)}` : ""}`;

  const { data, isLoading, error } = useQuery<{ success: boolean; accounts: TradingAccount[] }>({
    queryKey: [tradingUrl],
    enabled: !!user?.usr && !!user?.pwd,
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
          <ThemedText style={{ marginTop: 12, color: "#64748B" }}>Loading...</ThemedText>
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
            No MF Trade IDs available
          </ThemedText>
        </View>
      ) : (
        accounts.map((account, index) => (
          <View key={`${account.arn}-${index}`} style={[styles.card, { backgroundColor: theme.card, borderColor: "#E2E8F0" }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBg, { backgroundColor: "#0A4D6810" }]}>
                <Feather name="briefcase" size={20} color="#0A4D68" />
              </View>
              <View style={{ flex: 1 }}>
                <ThemedText style={[styles.gatewayName, { color: theme.text }]}>
                  {account.gatewayName || "Trading Gateway"}
                </ThemedText>
                <ThemedText style={[styles.arnText, { color: "#64748B" }]}>
                  ARN: {account.arn}
                </ThemedText>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.iinSection}>
              <View style={styles.iinHeader}>
                <Feather name="list" size={16} color="#0A4D68" />
                <ThemedText style={[styles.iinTitle, { color: theme.text }]}>Mapped IIN(s)</ThemedText>
              </View>
              {account.iins.length > 0 ? (
                account.iins.map((item, i) => (
                  <View key={i} style={[styles.iinCard, { backgroundColor: theme.background }]}>
                    <View style={styles.iinCardRow}>
                      <ThemedText style={{ fontSize: 15, fontWeight: "600", color: theme.text }}>{item.invName}</ThemedText>
                      <View style={[styles.statusBadge, { backgroundColor: item.isActive ? "#22C55E15" : "#E6394615" }]}>
                        <ThemedText style={{ fontSize: 11, fontWeight: "600", color: item.isActive ? "#22C55E" : "#E63946" }}>
                          {item.isActive ? "Active" : "Inactive"}
                        </ThemedText>
                      </View>
                    </View>
                    <View style={styles.iinDetailRow}>
                      <ThemedText style={styles.iinDetailLabel}>IIN</ThemedText>
                      <ThemedText style={[styles.iinDetailValue, { color: theme.text }]}>{item.iin}</ThemedText>
                    </View>
                    <View style={styles.iinDetailRow}>
                      <ThemedText style={styles.iinDetailLabel}>PAN</ThemedText>
                      <ThemedText style={[styles.iinDetailValue, { color: theme.text }]}>{item.pan}</ThemedText>
                    </View>
                    {item.iinTag ? (
                      <View style={styles.iinDetailRow}>
                        <ThemedText style={styles.iinDetailLabel}>Tag</ThemedText>
                        <ThemedText style={[styles.iinDetailValue, { color: theme.text }]}>{item.iinTag}</ThemedText>
                      </View>
                    ) : null}
                  </View>
                ))
              ) : (
                <ThemedText style={{ fontSize: 13, color: "#94A3B8", fontStyle: "italic" }}>
                  No IIN linked to this investor
                </ThemedText>
              )}
            </View>
          </View>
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
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 12,
  },
  iinSection: {
    marginTop: 4,
  },
  iinHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 10,
  },
  iinTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  iinCard: {
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  iinCardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  iinDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  iinDetailLabel: {
    fontSize: 13,
    color: "#64748B",
  },
  iinDetailValue: {
    fontSize: 14,
    fontWeight: "500",
  },
});

import React, { useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute } from "@react-navigation/native";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";

function parseNum(v: any): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/,/g, ""));
  return isNaN(n) ? 0 : n;
}

function formatIndianNumber(num: number): string {
  if (num === 0) return "0";
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const parts = abs.toFixed(2).split(".");
  const intPart = parts[0];
  const decPart = parts[1];
  let result = "";
  if (intPart.length <= 3) {
    result = intPart;
  } else {
    result = intPart.slice(-3);
    let rest = intPart.slice(0, -3);
    while (rest.length > 2) {
      result = rest.slice(-2) + "," + result;
      rest = rest.slice(0, -2);
    }
    if (rest.length > 0) result = rest + "," + result;
  }
  return (isNeg ? "-" : "") + result + "." + decPart;
}

function formatRupeesCompact(rupees: number): string {
  if (rupees === 0) return "\u20B90";
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  if (abs >= 10000000) {
    return `${sign}\u20B9${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}\u20B9${(abs / 100000).toFixed(2)} L`;
  }
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs)).split(".")[0]}`;
}

interface MappedFolio {
  folio: string;
  scheme_id: string;
  scheme_name: string;
  bal_units: string;
  nav: string;
  nav_date: string;
  curr_val: string;
}

export default function GoalMappedSchemesScreen() {
  const { theme } = useTheme();
  const { user, selectedMemberId } = useAuth();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const gid = route.params?.gid;
  const goalName = route.params?.goalName || "Goal";

  const { data, isLoading, isError } = useQuery<{ success: boolean; folios: MappedFolio[] }>({
    queryKey: ["/api/goals/mapped-schemes", user?.usr, gid, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || !gid) return { success: false, folios: [] };
      const url = new URL("/api/goals/mapped-schemes", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("gid", gid);
      if (selectedMemberId && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, folios: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!gid,
    staleTime: 30 * 60 * 1000,
  });

  const folios = data?.folios || [];
  const totalValue = useMemo(() => folios.reduce((sum, f) => sum + parseNum(f.curr_val), 0), [folios]);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl, paddingHorizontal: Spacing.md }}
    >
      <View style={[styles.headerCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.headerCardIcon}>
          <Feather name="target" size={22} color="#0A4D68" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerGoalName, { color: theme.text }]}>{goalName}</Text>
          <Text style={[styles.headerGoalSub, { color: theme.textSecondary }]}>
            {folios.length} scheme{folios.length !== 1 ? "s" : ""} mapped
          </Text>
        </View>
        <View style={styles.headerTotalWrap}>
          <Text style={[styles.headerTotalLabel, { color: theme.textSecondary }]}>Total Value</Text>
          <Text style={[styles.headerTotalValue, { color: "#0A4D68" }]}>{formatRupeesCompact(totalValue)}</Text>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color="#0A4D68" />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading mapped schemes...</Text>
        </View>
      ) : isError ? (
        <View style={[styles.errorCard, { borderColor: "#EF4444" }]}>
          <Feather name="alert-circle" size={20} color="#EF4444" />
          <Text style={styles.errorText}>Failed to load mapped schemes</Text>
        </View>
      ) : folios.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="inbox" size={32} color={theme.textSecondary} />
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No schemes mapped to this goal</Text>
        </View>
      ) : (
        folios.map((folio, idx) => {
          const currVal = parseNum(folio.curr_val);
          const pct = totalValue > 0 ? (currVal / totalValue) * 100 : 0;
          return (
            <View
              key={`${folio.folio}-${folio.scheme_id}-${idx}`}
              style={[styles.schemeCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            >
              <Text style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>{folio.scheme_name}</Text>
              <View style={styles.schemeRow}>
                <View style={styles.schemeField}>
                  <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Folio</Text>
                  <Text style={[styles.schemeVal, { color: theme.text }]}>{folio.folio}</Text>
                </View>
                <View style={styles.schemeField}>
                  <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Units</Text>
                  <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(folio.bal_units).toFixed(3)}</Text>
                </View>
              </View>
              <View style={styles.schemeRow}>
                <View style={styles.schemeField}>
                  <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV</Text>
                  <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(folio.nav).toFixed(4)}</Text>
                </View>
                <View style={styles.schemeField}>
                  <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV Date</Text>
                  <Text style={[styles.schemeVal, { color: theme.text }]}>{folio.nav_date}</Text>
                </View>
              </View>
              <View style={[styles.schemeValueRow, { borderTopColor: theme.border }]}>
                <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Current Value</Text>
                <View style={styles.schemeValueRight}>
                  <Text style={[styles.schemeValueAmt, { color: "#0A4D68" }]}>{"\u20B9"}{formatIndianNumber(currVal)}</Text>
                  <Text style={[styles.schemePct, { color: theme.textSecondary }]}>({pct.toFixed(1)}%)</Text>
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
  container: { flex: 1 },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
  },
  headerCardIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#E8F4F8",
    alignItems: "center",
    justifyContent: "center",
  },
  headerGoalName: { fontSize: 16, fontWeight: "700" },
  headerGoalSub: { fontSize: 12, marginTop: 2 },
  headerTotalWrap: { alignItems: "flex-end" },
  headerTotalLabel: { fontSize: 11 },
  headerTotalValue: { fontSize: 16, fontWeight: "700", marginTop: 2 },
  loadingWrap: { alignItems: "center", marginTop: 60, gap: 12 },
  loadingText: { fontSize: 14 },
  errorCard: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  errorText: { color: "#EF4444", fontSize: 14 },
  emptyCard: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: 40,
    alignItems: "center",
    gap: 12,
  },
  emptyText: { fontSize: 14, textAlign: "center" },
  schemeCard: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: 14,
    marginBottom: 12,
  },
  schemeName: { fontSize: 14, fontWeight: "600", marginBottom: 10 },
  schemeRow: { flexDirection: "row", marginBottom: 8 },
  schemeField: { flex: 1 },
  schemeLabel: { fontSize: 11, marginBottom: 2 },
  schemeVal: { fontSize: 13, fontWeight: "500" },
  schemeValueRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 4,
  },
  schemeValueLabel: { fontSize: 12 },
  schemeValueRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  schemeValueAmt: { fontSize: 15, fontWeight: "700" },
  schemePct: { fontSize: 12 },
});

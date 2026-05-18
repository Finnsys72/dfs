import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Modal,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute } from "@react-navigation/native";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl, apiRequest } from "@/lib/query-client";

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
    return `${sign}\u20B9${(abs / 10000000).toFixed(4)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}\u20B9${(abs / 100000).toFixed(2)} L`;
  }
  if (abs >= 1000) {
    return `${sign}\u20B9${(abs / 1000).toFixed(2)} K`;
  }
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs)).split(".")[0]}`;
}

interface MappedFolio {
  folio: string;
  actualfolio?: string;
  scheme_id: string;
  scheme_name: string;
  bal_units: string;
  nav: string;
  nav_date: string;
  curr_val: string;
  schemeid?: string;
  schemename?: string;
  balunits?: string;
  navdate?: string;
  currval?: string;
}

function getFolioField(f: MappedFolio) {
  return {
    folio: f.actualfolio || f.folio,
    schemeId: f.scheme_id || f.schemeid || "",
    schemeName: f.scheme_name || f.schemename || "",
    balUnits: f.bal_units || f.balunits || "0",
    navVal: f.nav || "0",
    navDate: f.nav_date || f.navdate || "",
    currVal: f.curr_val || f.currval || "0",
  };
}

export default function GoalMappedSchemesScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId } = useFamily();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const queryClient = useQueryClient();
  const gid = route.params?.gid;
  const goalName = route.params?.goalName || "Goal";

  const [mappingStatus, setMappingStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [unmapConfirm, setUnmapConfirm] = useState<MappedFolio | null>(null);
  const [unmapping, setUnmapping] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<{ success: boolean; folios: MappedFolio[] }>({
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
      url.searchParams.set("fresh", "1");
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, folios: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!gid,
    staleTime: 60 * 1000,
  });

  const folios = data?.folios || [];
  const totalValue = useMemo(() => folios.reduce((sum, f) => sum + parseNum(getFolioField(f).currVal), 0), [folios]);

  const handleUnmapScheme = useCallback(async () => {
    if (!unmapConfirm || !user?.usr || !user?.pwd || !gid) return;
    setUnmapping(true);
    try {
      const fields = getFolioField(unmapConfirm);
      const res = await apiRequest("POST", "/api/goals/unmap-scheme", {
        usr: user.usr,
        pwd: user.pwd,
        gid,
        folio: unmapConfirm.folio,
        scheme_id: fields.schemeId,
        invid: selectedMemberId && String(selectedMemberId) !== "0" ? String(selectedMemberId) : undefined,
      });
      const result = await res.json();
      setUnmapConfirm(null);
      if (result.success) {
        setMappingStatus({ type: "success", message: "Scheme unmapped successfully" });
        queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-schemes", user.usr, gid, selectedMemberId] });
        queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-investments"] });
      } else {
        setMappingStatus({ type: "error", message: result.message || "Failed to unmap scheme" });
      }
    } catch (err: any) {
      setUnmapConfirm(null);
      setMappingStatus({ type: "error", message: err?.message || "Network error" });
    } finally {
      setUnmapping(false);
      setTimeout(() => setMappingStatus(null), 4000);
    }
  }, [unmapConfirm, user, gid, selectedMemberId, queryClient]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + 80, paddingHorizontal: Spacing.md }}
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

        {mappingStatus ? (
          <View style={[
            styles.statusBanner,
            { borderColor: mappingStatus.type === "success" ? "#00C896" : "#EF4444", backgroundColor: mappingStatus.type === "success" ? "#E8FFF5" : "#FEF2F2" },
          ]}>
            <Feather name={mappingStatus.type === "success" ? "check-circle" : "alert-circle"} size={16} color={mappingStatus.type === "success" ? "#00C896" : "#EF4444"} />
            <Text style={[styles.statusText, { color: mappingStatus.type === "success" ? "#065F46" : "#991B1B" }]}>{mappingStatus.message}</Text>
          </View>
        ) : null}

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
            <Text style={[styles.emptySubText, { color: theme.textSecondary }]}>Go back to your Goal to map schemes from your portfolio</Text>
          </View>
        ) : (
          folios.map((folio, idx) => {
            const f = getFolioField(folio);
            const currVal = parseNum(f.currVal);
            const pct = totalValue > 0 ? (currVal / totalValue) * 100 : 0;
            return (
              <View
                key={`${folio.folio}-${f.schemeId}-${idx}`}
                style={[styles.schemeCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
              >
                <View style={styles.schemeHeader}>
                  <Text style={[styles.schemeName, { color: theme.text, flex: 1 }]} numberOfLines={2}>{f.schemeName}</Text>
                  <Pressable
                    onPress={() => setUnmapConfirm(folio)}
                    style={styles.unmapBtn}
                    testID={`button-unmap-${f.schemeId}-${idx}`}
                  >
                    <Feather name="x-circle" size={18} color="#EF4444" />
                  </Pressable>
                </View>
                <View style={styles.schemeRow}>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Folio</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{f.folio}</Text>
                  </View>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Units</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(f.balUnits).toFixed(3)}</Text>
                  </View>
                </View>
                <View style={styles.schemeRow}>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(f.navVal).toFixed(4)}</Text>
                  </View>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV Date</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{f.navDate}</Text>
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


      <Modal visible={unmapConfirm !== null} transparent animationType="fade" onRequestClose={() => setUnmapConfirm(null)}>
        <View style={styles.confirmOverlay}>
          <View style={[styles.confirmCard, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.confirmIconWrap}>
              <Feather name="alert-triangle" size={28} color="#E5A525" />
            </View>
            <Text style={[styles.confirmTitle, { color: theme.text }]}>Unmap Scheme</Text>
            <Text style={[styles.confirmMessage, { color: theme.textSecondary }]}>
              Are you sure you want to unmap this scheme from your Goal?
            </Text>
            {unmapConfirm ? (
              <View style={[styles.confirmSchemeInfo, { borderColor: theme.border }]}>
                <Text style={[styles.confirmSchemeName, { color: theme.text }]} numberOfLines={2}>{getFolioField(unmapConfirm).schemeName}</Text>
                <Text style={[styles.confirmFolio, { color: theme.textSecondary }]}>Folio: {getFolioField(unmapConfirm).folio}</Text>
              </View>
            ) : null}
            <View style={styles.confirmActions}>
              <Pressable
                onPress={() => setUnmapConfirm(null)}
                style={[styles.confirmCancelBtn, { borderColor: theme.border }]}
                testID="button-cancel-unmap"
              >
                <Text style={[styles.confirmCancelText, { color: theme.text }]}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleUnmapScheme}
                style={[styles.confirmDeleteBtn, unmapping ? { opacity: 0.6 } : null]}
                disabled={unmapping}
                testID="button-confirm-unmap"
              >
                {unmapping ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmDeleteText}>Yes, Unmap</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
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
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 12,
  },
  statusText: { fontSize: 13, fontWeight: "500", flex: 1 },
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
  emptySubText: { fontSize: 12, textAlign: "center", marginTop: 4 },
  schemeCard: {
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: 14,
    marginBottom: 12,
  },
  schemeHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
    gap: 8,
  },
  schemeName: { fontSize: 14, fontWeight: "600" },
  unmapBtn: {
    padding: 4,
    marginTop: -2,
  },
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
  confirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  confirmCard: {
    width: "100%",
    maxWidth: 340,
    borderRadius: BorderRadius.lg,
    padding: 24,
    alignItems: "center",
  },
  confirmIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  confirmTitle: { fontSize: 18, fontWeight: "700", marginBottom: 8 },
  confirmMessage: { fontSize: 14, textAlign: "center", lineHeight: 20, marginBottom: 16 },
  confirmSchemeInfo: {
    width: "100%",
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 12,
    marginBottom: 20,
  },
  confirmSchemeName: { fontSize: 13, fontWeight: "600", marginBottom: 4 },
  confirmFolio: { fontSize: 12 },
  confirmActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: "center",
  },
  confirmCancelText: { fontSize: 14, fontWeight: "600" },
  confirmDeleteBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    backgroundColor: "#EF4444",
    alignItems: "center",
    justifyContent: "center",
  },
  confirmDeleteText: { color: "#fff", fontSize: 14, fontWeight: "600" },
});

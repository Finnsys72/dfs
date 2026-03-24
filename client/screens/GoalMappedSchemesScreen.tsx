import React, { useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Modal,
  TextInput,
  FlatList,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute } from "@react-navigation/native";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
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
    return `${sign}\u20B9${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}\u20B9${(abs / 100000).toFixed(2)} L`;
  }
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs)).split(".")[0]}`;
}

interface MappedFolio {
  folio: string;
  actualfolio: string;
  schemeid: string;
  schemename: string;
  balunits: string;
  nav: string;
  navdate: string;
  currval: string;
}

interface PortfolioHolding {
  folio: string;
  actualfolio: string;
  schemeid: string;
  schemename: string;
  cval: string;
  balunits: string;
  currnav: string;
}

export default function GoalMappedSchemesScreen() {
  const { theme } = useTheme();
  const { user, selectedMemberId } = useAuth();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const queryClient = useQueryClient();
  const gid = route.params?.gid;
  const goalName = route.params?.goalName || "Goal";

  const [showPicker, setShowPicker] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [selectedHoldings, setSelectedHoldings] = useState<Set<string>>(new Set());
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
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, folios: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!gid,
    staleTime: 30 * 60 * 1000,
  });

  const { data: portfolioData, isLoading: portfolioLoading } = useQuery<{ success: boolean; holdings: PortfolioHolding[] }>({
    queryKey: ["/api/portfolio-holdings-for-goal", user?.usr, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return { success: false, holdings: [] };
      const url = new URL("/api/portfolio", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, holdings: [] };
      return response.json();
    },
    enabled: !!user?.usr && showPicker,
    staleTime: 30 * 60 * 1000,
  });

  const mapSchemeMutation = useMutation({
    mutationFn: async ({ folio, scheme_id }: { folio: string; scheme_id: string }) => {
      const res = await apiRequest("POST", "/api/goals/map-scheme", {
        usr: user?.usr,
        pwd: user?.pwd,
        gid,
        folio,
        scheme_id,
        invid: selectedMemberId && String(selectedMemberId) !== "0" ? String(selectedMemberId) : undefined,
      });
      return res.json();
    },
  });

  const folios = data?.folios || [];
  const totalValue = useMemo(() => folios.reduce((sum, f) => sum + parseNum(f.currval), 0), [folios]);

  const alreadyMappedKeys = useMemo(() => {
    const keys = new Set<string>();
    folios.forEach(f => keys.add(`${f.folio}__${f.schemeid}`));
    return keys;
  }, [folios]);

  const availableHoldings = useMemo(() => {
    if (!portfolioData?.holdings) return [];
    return portfolioData.holdings.filter(h => {
      const actualFolio = h.actualfolio || h.folio;
      const key = `${actualFolio}__${h.schemeid}`;
      if (alreadyMappedKeys.has(key)) return false;
      if (!searchText.trim()) return true;
      const q = searchText.toLowerCase();
      return (
        (h.schemename || "").toLowerCase().includes(q) ||
        (h.folio || "").toLowerCase().includes(q) ||
        (h.actualfolio || "").toLowerCase().includes(q)
      );
    });
  }, [portfolioData?.holdings, alreadyMappedKeys, searchText]);

  const toggleHolding = useCallback((key: string) => {
    setSelectedHoldings(prev => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const handleSubmitMapping = useCallback(async () => {
    if (selectedHoldings.size === 0) return;
    const holdings = portfolioData?.holdings || [];
    let successCount = 0;
    let failCount = 0;
    let lastError = "";

    for (const key of selectedHoldings) {
      const [folio, schemeId] = key.split("__");
      try {
        const result = await mapSchemeMutation.mutateAsync({ folio, scheme_id: schemeId });
        if (result.success) {
          successCount++;
        } else {
          failCount++;
          lastError = result.message || "Mapping failed";
        }
      } catch (err: any) {
        failCount++;
        lastError = err?.message || "Network error";
      }
    }

    setSelectedHoldings(new Set());
    setShowPicker(false);
    setSearchText("");

    queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-schemes", user?.usr, gid, selectedMemberId] });
    queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-investments"] });

    if (failCount === 0) {
      setMappingStatus({ type: "success", message: `${successCount} scheme${successCount > 1 ? "s" : ""} mapped successfully` });
    } else {
      setMappingStatus({ type: "error", message: `${successCount} mapped, ${failCount} failed${lastError ? `: ${lastError}` : ""}` });
    }
    setTimeout(() => setMappingStatus(null), 4000);
  }, [selectedHoldings, portfolioData, mapSchemeMutation, queryClient, user?.usr, gid, selectedMemberId]);

  const handleUnmapScheme = useCallback(async () => {
    if (!unmapConfirm || !user?.usr || !user?.pwd || !gid) return;
    setUnmapping(true);
    try {
      const res = await apiRequest("POST", "/api/goals/unmap-scheme", {
        usr: user.usr,
        pwd: user.pwd,
        gid,
        folio: unmapConfirm.folio,
        scheme_id: unmapConfirm.schemeid,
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

  const renderHoldingItem = useCallback(({ item }: { item: PortfolioHolding }) => {
    const actualFolio = item.actualfolio || item.folio;
    const key = `${actualFolio}__${item.schemeid}`;
    const isSelected = selectedHoldings.has(key);
    const val = parseNum(item.cval);

    return (
      <Pressable
        onPress={() => toggleHolding(key)}
        style={[
          styles.holdingItem,
          { backgroundColor: theme.cardBackground, borderColor: isSelected ? "#00C896" : theme.border },
          isSelected ? { borderWidth: 2 } : null,
        ]}
        testID={`holding-${item.schemeid}`}
      >
        <View style={styles.holdingCheck}>
          <View style={[styles.checkbox, isSelected ? styles.checkboxChecked : { borderColor: theme.border }]}>
            {isSelected ? <Feather name="check" size={14} color="#fff" /> : null}
          </View>
        </View>
        <View style={styles.holdingInfo}>
          <Text style={[styles.holdingName, { color: theme.text }]} numberOfLines={2}>{item.schemename}</Text>
          <View style={styles.holdingMeta}>
            <Text style={[styles.holdingMetaText, { color: theme.textSecondary }]}>Folio: {item.actualfolio || item.folio}</Text>
            <Text style={[styles.holdingMetaText, { color: "#0A4D68", fontWeight: "600" }]}>{formatRupeesCompact(val)}</Text>
          </View>
        </View>
      </Pressable>
    );
  }, [selectedHoldings, toggleHolding, theme]);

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
            <Text style={[styles.emptySubText, { color: theme.textSecondary }]}>Tap the button below to map schemes from your portfolio</Text>
          </View>
        ) : (
          folios.map((folio, idx) => {
            const currVal = parseNum(folio.currval);
            const pct = totalValue > 0 ? (currVal / totalValue) * 100 : 0;
            return (
              <View
                key={`${folio.folio}-${folio.schemeid}-${idx}`}
                style={[styles.schemeCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
              >
                <View style={styles.schemeHeader}>
                  <Text style={[styles.schemeName, { color: theme.text, flex: 1 }]} numberOfLines={2}>{folio.schemename}</Text>
                  <Pressable
                    onPress={() => setUnmapConfirm(folio)}
                    style={styles.unmapBtn}
                    testID={`button-unmap-${folio.schemeid}-${idx}`}
                  >
                    <Feather name="x-circle" size={18} color="#EF4444" />
                  </Pressable>
                </View>
                <View style={styles.schemeRow}>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Folio</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{folio.actualfolio || folio.folio}</Text>
                  </View>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>Units</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(folio.balunits).toFixed(3)}</Text>
                  </View>
                </View>
                <View style={styles.schemeRow}>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{parseNum(folio.nav).toFixed(4)}</Text>
                  </View>
                  <View style={styles.schemeField}>
                    <Text style={[styles.schemeLabel, { color: theme.textSecondary }]}>NAV Date</Text>
                    <Text style={[styles.schemeVal, { color: theme.text }]}>{folio.navdate}</Text>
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

      <View style={[styles.fabContainer, { bottom: insets.bottom + 16 }]}>
        <Pressable
          onPress={() => { setShowPicker(true); setSelectedHoldings(new Set()); setSearchText(""); }}
          style={styles.fab}
          testID="button-map-new-scheme"
        >
          <Feather name="plus" size={20} color="#fff" />
          <Text style={styles.fabText}>Map Scheme</Text>
        </Pressable>
      </View>

      <Modal visible={showPicker} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowPicker(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Select Schemes to Map</Text>
            <Pressable onPress={() => setShowPicker(false)} testID="button-close-picker">
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <View style={[styles.searchWrap, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search by scheme name or folio..."
              placeholderTextColor={theme.textSecondary}
              value={searchText}
              onChangeText={setSearchText}
              testID="input-search-schemes"
            />
            {searchText.length > 0 ? (
              <Pressable onPress={() => setSearchText("")}>
                <Feather name="x-circle" size={16} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {selectedHoldings.size > 0 ? (
            <View style={styles.selectedBanner}>
              <Text style={styles.selectedBannerText}>{selectedHoldings.size} scheme{selectedHoldings.size > 1 ? "s" : ""} selected</Text>
            </View>
          ) : null}

          {portfolioLoading ? (
            <View style={styles.loadingWrap}>
              <ActivityIndicator size="large" color="#0A4D68" />
              <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading your portfolio...</Text>
            </View>
          ) : availableHoldings.length === 0 ? (
            <View style={styles.loadingWrap}>
              <Feather name="check-circle" size={32} color="#00C896" />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {searchText.trim() ? "No matching schemes found" : "All schemes are already mapped to this goal"}
              </Text>
            </View>
          ) : (
            <FlatList
              data={availableHoldings}
              renderItem={renderHoldingItem}
              keyExtractor={(item, idx) => `${item.actualfolio || item.folio}__${item.schemeid}__${idx}`}
              contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingBottom: 100 }}
              ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
            />
          )}

          {selectedHoldings.size > 0 ? (
            <View style={[styles.modalFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
              <Pressable
                onPress={handleSubmitMapping}
                style={[styles.submitBtn, mapSchemeMutation.isPending ? { opacity: 0.6 } : null]}
                disabled={mapSchemeMutation.isPending}
                testID="button-submit-mapping"
              >
                {mapSchemeMutation.isPending ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Feather name="check" size={18} color="#fff" />
                    <Text style={styles.submitBtnText}>Map {selectedHoldings.size} Scheme{selectedHoldings.size > 1 ? "s" : ""}</Text>
                  </>
                )}
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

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
                <Text style={[styles.confirmSchemeName, { color: theme.text }]} numberOfLines={2}>{unmapConfirm.schemename}</Text>
                <Text style={[styles.confirmFolio, { color: theme.textSecondary }]}>Folio: {unmapConfirm.folio}</Text>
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
  fabContainer: {
    position: "absolute",
    right: 16,
    alignItems: "flex-end",
  },
  fab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0A4D68",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 28,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  fabText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 18, fontWeight: "700" },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    margin: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, padding: 0 },
  selectedBanner: {
    backgroundColor: "#E8F4F8",
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
  },
  selectedBannerText: { fontSize: 13, fontWeight: "600", color: "#0A4D68" },
  holdingItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: 10,
  },
  holdingCheck: { width: 28, alignItems: "center" },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: "#00C896",
    borderColor: "#00C896",
  },
  holdingInfo: { flex: 1 },
  holdingName: { fontSize: 13, fontWeight: "600", marginBottom: 4 },
  holdingMeta: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  holdingMetaText: { fontSize: 11 },
  modalFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
    borderTopWidth: 1,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#00C896",
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
  },
  submitBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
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

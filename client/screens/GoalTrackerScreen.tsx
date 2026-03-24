import React, { useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { getApiUrl } from "@/lib/query-client";
import { Spacing } from "@/constants/theme";
import ThemedText from "@/components/ThemedText";

function parseNum(v: any): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/,/g, ""));
  return isNaN(n) ? 0 : n;
}

function formatRupees(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 10000000) return `${(val / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${(val / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `${(val / 1000).toFixed(2)} K`;
  return val.toFixed(2);
}

function formatLakhsCr(val: string | number | undefined): string {
  if (val === undefined || val === null || val === "") return "-";
  let num = typeof val === "string" ? parseFloat(String(val).replace(/,/g, "")) : val;
  if (isNaN(num)) return "-";
  num = num * 100000;
  return formatRupees(num);
}

function getGoalTypeLabel(goalType: string | number | undefined): string {
  switch (String(goalType)) {
    case "1": return "Child's Education";
    case "2": return "Child's Marriage";
    case "3": return "Retirement";
    case "4": return "Wealth Building";
    default: return "Goal";
  }
}

function parseDateStr(dateStr: string): Date | null {
  if (!dateStr) return null;
  const months: Record<string, number> = {
    Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
    Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
  };
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = months[parts[1]];
    const year = parseInt(parts[2], 10);
    if (!isNaN(day) && month !== undefined && !isNaN(year)) {
      return new Date(year, month, day);
    }
  }
  return null;
}

function getCurrentFY(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  if (month >= 3) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

interface GoalTrackerData {
  gid: string;
  goalName: string;
  goalType: string;
  investor: string;
  targetYear: number;
  completedTenure: number;
  targetAmount: number;
  totalRequirement: number;
  annualContribTarget: number;
  annualContribActual: number;
  annualContribDeficit: number;
  fundValueTarget: number;
  fundValueActual: number;
  fundValueDeficit: number;
}

export default function GoalTrackerScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  const { data: familyData } = useQuery<any>({
    queryKey: ["/api/family", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/family", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr,
    staleTime: 30 * 60 * 1000,
  });

  const { data: goalsData, isLoading: goalsLoading } = useQuery<any>({
    queryKey: ["/api/goals", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/goals", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr,
    staleTime: 30 * 60 * 1000,
  });

  const gidList = useMemo(() => {
    return (goalsData?.goals || []).map((g: any) => g.gid).filter(Boolean);
  }, [goalsData]);

  const { data: mappedData, isLoading: mappedLoading } = useQuery<any>({
    queryKey: ["/api/goals/mapped-investments", user?.usr, gidList.join(",")],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || gidList.length === 0) return null;
      const url = new URL("/api/goals/mapped-investments", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("gids", gidList.join(","));
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr && gidList.length > 0,
    staleTime: 30 * 60 * 1000,
  });

  const { data: portfolioData } = useQuery<any>({
    queryKey: ["/api/portfolio", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/portfolio", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr,
    staleTime: 30 * 60 * 1000,
  });

  const trackerData = useMemo<GoalTrackerData[]>(() => {
    const goals = goalsData?.goals || [];
    if (goals.length === 0) return [];

    const mapped = mappedData?.mappedByGoal || {};
    const goalInvestmentFolios = mappedData?.goalInvestmentFolios || {};
    const holdings = portfolioData?.holdings || [];

    const holdingsByFolio: Record<string, any> = {};
    holdings.forEach((h: any) => {
      const folio = String(h.folio || h.actualfolio || "").trim();
      const actualFolio = String(h.actualfolio || h.folio || "").trim();
      if (folio) holdingsByFolio[folio] = h;
      if (actualFolio && actualFolio !== folio) holdingsByFolio[actualFolio] = h;
    });

    const investorName = user?.invname || "Client";

    return goals.map((goal: any) => {
      const gid = goal.gid;
      const goalName = String(goal.goalname || goal.goal_name || goal.name || "Goal");
      const goalType = getGoalTypeLabel(goal.goal_type);

      const targetYearRaw = parseNum(goal.goalyear || goal.goal_year || goal.target_year);
      const startDate = parseDateStr(goal.start_date || "");
      const now = new Date();

      let completedTenure = 0;
      let totalYears = 0;
      if (startDate && targetYearRaw > 0) {
        const endDate = new Date(targetYearRaw, startDate.getMonth(), startDate.getDate());
        const totalMs = endDate.getTime() - startDate.getTime();
        const elapsedMs = now.getTime() - startDate.getTime();
        totalYears = totalMs / (365.25 * 24 * 60 * 60 * 1000);
        if (totalMs > 0) {
          completedTenure = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));
        }
      }

      const netFutureValue = parseNum(goal.net_future_value) * 100000;
      const annualInvestLakhs = parseNum(goal.annual_invest);
      const annualContribTarget = annualInvestLakhs * 100000;
      const lumpsumInvestLakhs = parseNum(goal.lumpsum_invest);
      const totalRequirement = netFutureValue;

      const goalMapped = mapped[gid] || { sipTotal: 0, corpusTotal: 0, holdings: 0 };
      const annualContribActual = goalMapped.sipTotal * 12;
      const annualContribDeficit = annualContribActual - annualContribTarget;

      const goalFolios = goalInvestmentFolios[gid] || [];
      let fundValueActual = 0;
      goalFolios.forEach((f: any) => {
        const folio = String(f.folio || "").trim();
        const h = holdingsByFolio[folio];
        if (h) {
          const cval = typeof h.cval === "string" ? parseFloat(h.cval.replace(/,/g, "")) : (h.cval || 0);
          fundValueActual += isNaN(cval) ? 0 : cval;
        }
      });

      let fundValueTarget = 0;
      if (totalYears > 0 && completedTenure > 0) {
        const roi = parseNum(goal.roi) / 100;
        const yearsElapsed = totalYears * (completedTenure / 100);
        if (roi > 0 && annualContribTarget > 0) {
          fundValueTarget = annualContribTarget * ((Math.pow(1 + roi, yearsElapsed) - 1) / roi);
        }
        if (lumpsumInvestLakhs > 0) {
          fundValueTarget += lumpsumInvestLakhs * 100000 * Math.pow(1 + roi, yearsElapsed);
        }
      }
      const fundValueDeficit = fundValueActual - fundValueTarget;

      return {
        gid,
        goalName,
        goalType,
        investor: investorName,
        targetYear: targetYearRaw,
        completedTenure,
        targetAmount: netFutureValue,
        totalRequirement,
        annualContribTarget,
        annualContribActual,
        annualContribDeficit,
        fundValueTarget,
        fundValueActual,
        fundValueDeficit,
      };
    });
  }, [goalsData, mappedData, portfolioData, user]);

  const totals = useMemo(() => {
    return trackerData.reduce(
      (acc, g) => ({
        totalRequirement: acc.totalRequirement + g.totalRequirement,
        annualContribTarget: acc.annualContribTarget + g.annualContribTarget,
        annualContribActual: acc.annualContribActual + g.annualContribActual,
        annualContribDeficit: acc.annualContribDeficit + g.annualContribDeficit,
        fundValueTarget: acc.fundValueTarget + g.fundValueTarget,
        fundValueActual: acc.fundValueActual + g.fundValueActual,
        fundValueDeficit: acc.fundValueDeficit + g.fundValueDeficit,
      }),
      {
        totalRequirement: 0,
        annualContribTarget: 0,
        annualContribActual: 0,
        annualContribDeficit: 0,
        fundValueTarget: 0,
        fundValueActual: 0,
        fundValueDeficit: 0,
      }
    );
  }, [trackerData]);

  const isLoading = goalsLoading || mappedLoading;
  const finYear = getCurrentFY();

  const renderValueRow = (
    label: string,
    target: number,
    actual: number,
    deficit: number,
    iconName: any,
    accentColor: string
  ) => (
    <View style={[styles.sectionBlock, { borderLeftColor: accentColor }]}>
      <View style={styles.sectionHeader}>
        <Feather name={iconName} size={14} color={accentColor} />
        <ThemedText style={[styles.sectionLabel, { color: accentColor }]}>{label}</ThemedText>
      </View>
      <View style={styles.triRow}>
        <View style={styles.triCell}>
          <ThemedText style={[styles.triCellLabel, { color: theme.textSecondary }]}>Target</ThemedText>
          <ThemedText style={[styles.triCellValue, { color: theme.text }]}>{"\u20B9"}{formatRupees(target)}</ThemedText>
        </View>
        <View style={[styles.triCell, styles.triCellCenter]}>
          <ThemedText style={[styles.triCellLabel, { color: theme.textSecondary }]}>Actual</ThemedText>
          <ThemedText style={[styles.triCellValue, { color: actual > 0 ? "#0A4D68" : theme.textSecondary }]}>{"\u20B9"}{formatRupees(actual)}</ThemedText>
        </View>
        <View style={styles.triCell}>
          <ThemedText style={[styles.triCellLabel, { color: theme.textSecondary }]}>
            {deficit >= 0 ? "Surplus" : "Deficit"}
          </ThemedText>
          <ThemedText style={[styles.triCellValue, { color: deficit >= 0 ? "#22C55E" : "#E63946" }]}>
            {deficit >= 0 ? "+" : ""}{"\u20B9"}{formatRupees(Math.abs(deficit))}
          </ThemedText>
        </View>
      </View>
    </View>
  );

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.md,
        paddingBottom: insets.bottom + Spacing.xl + 80,
        paddingHorizontal: 16,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.fyBadge, { backgroundColor: "#0A4D6810" }]}>
        <Feather name="calendar" size={14} color="#0A4D68" />
        <ThemedText style={styles.fyText}>FY {finYear}</ThemedText>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0A4D68" />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading goal tracker...
          </ThemedText>
        </View>
      ) : trackerData.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Feather name="target" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No goals found. Create goals from the Targets tab to start tracking.
          </ThemedText>
        </View>
      ) : (
        <>
          {trackerData.map((goal) => (
            <View key={goal.gid} style={[styles.goalCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <View style={styles.goalHeader}>
                <View style={{ flex: 1 }}>
                  <ThemedText style={[styles.goalName, { color: theme.text }]}>{goal.goalName}</ThemedText>
                  <ThemedText style={[styles.goalMeta, { color: theme.textSecondary }]}>
                    {goal.goalType}
                  </ThemedText>
                </View>
                <View style={styles.targetYearBadge}>
                  <ThemedText style={styles.targetYearText}>{goal.targetYear}</ThemedText>
                </View>
              </View>

              <View style={[styles.metaRow, { borderColor: theme.border }]}>
                <View style={styles.metaItem}>
                  <ThemedText style={[styles.metaLabel, { color: theme.textSecondary }]}>Investor</ThemedText>
                  <ThemedText style={[styles.metaValue, { color: theme.text }]}>{goal.investor}</ThemedText>
                </View>
                <View style={[styles.metaItem, { alignItems: "center" }]}>
                  <ThemedText style={[styles.metaLabel, { color: theme.textSecondary }]}>Tenure Done</ThemedText>
                  <ThemedText style={[styles.metaValue, { color: goal.completedTenure >= 75 ? "#E5A525" : "#0A4D68" }]}>
                    {goal.completedTenure.toFixed(1)}%
                  </ThemedText>
                </View>
                <View style={[styles.metaItem, { alignItems: "flex-end" }]}>
                  <ThemedText style={[styles.metaLabel, { color: theme.textSecondary }]}>Target Amount</ThemedText>
                  <ThemedText style={[styles.metaValue, { color: "#0A4D68" }]}>{"\u20B9"}{formatRupees(goal.targetAmount)}</ThemedText>
                </View>
              </View>

              <View style={[styles.tenureBar, { backgroundColor: theme.border }]}>
                <View
                  style={[
                    styles.tenureFill,
                    {
                      width: `${Math.min(100, goal.completedTenure)}%`,
                      backgroundColor: goal.completedTenure >= 75 ? "#E5A525" : "#0A4D68",
                    },
                  ]}
                />
              </View>

              {renderValueRow(
                "Annual Contribution Required",
                goal.annualContribTarget,
                goal.annualContribActual,
                goal.annualContribDeficit,
                "repeat",
                "#0A4D68"
              )}

              {renderValueRow(
                "Annual Fund Value Status",
                goal.fundValueTarget,
                goal.fundValueActual,
                goal.fundValueDeficit,
                "trending-up",
                "#00C896"
              )}
            </View>
          ))}

          <View style={[styles.totalsCard, { backgroundColor: "#0A4D68" }]}>
            <View style={styles.totalsHeader}>
              <Feather name="bar-chart-2" size={16} color="#fff" />
              <Text style={styles.totalsTitle}>Consolidated Summary</Text>
            </View>

            <View style={[styles.totalsRow, { borderBottomColor: "rgba(255,255,255,0.15)" }]}>
              <Text style={styles.totalsLabel}>Total Requirement</Text>
              <Text style={styles.totalsValue}>{"\u20B9"}{formatRupees(totals.totalRequirement)}</Text>
            </View>

            <View style={styles.totalsSectionTitle}>
              <Text style={styles.totalsSectionTitleText}>Annual Contribution</Text>
            </View>
            <View style={styles.totalsTriRow}>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>Target</Text>
                <Text style={styles.totalsCellValue}>{"\u20B9"}{formatRupees(totals.annualContribTarget)}</Text>
              </View>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>Actual</Text>
                <Text style={styles.totalsCellValue}>{"\u20B9"}{formatRupees(totals.annualContribActual)}</Text>
              </View>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>{totals.annualContribDeficit >= 0 ? "Surplus" : "Deficit"}</Text>
                <Text style={[styles.totalsCellValue, { color: totals.annualContribDeficit >= 0 ? "#86EFAC" : "#FCA5A5" }]}>
                  {totals.annualContribDeficit >= 0 ? "+" : ""}{"\u20B9"}{formatRupees(Math.abs(totals.annualContribDeficit))}
                </Text>
              </View>
            </View>

            <View style={styles.totalsSectionTitle}>
              <Text style={styles.totalsSectionTitleText}>Fund Value Status</Text>
            </View>
            <View style={styles.totalsTriRow}>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>Target</Text>
                <Text style={styles.totalsCellValue}>{"\u20B9"}{formatRupees(totals.fundValueTarget)}</Text>
              </View>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>Actual</Text>
                <Text style={styles.totalsCellValue}>{"\u20B9"}{formatRupees(totals.fundValueActual)}</Text>
              </View>
              <View style={styles.totalsTriCell}>
                <Text style={styles.totalsCellLabel}>{totals.fundValueDeficit >= 0 ? "Surplus" : "Deficit"}</Text>
                <Text style={[styles.totalsCellValue, { color: totals.fundValueDeficit >= 0 ? "#86EFAC" : "#FCA5A5" }]}>
                  {totals.fundValueDeficit >= 0 ? "+" : ""}{"\u20B9"}{formatRupees(Math.abs(totals.fundValueDeficit))}
                </Text>
              </View>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  fyBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
    marginBottom: 16,
  },
  fyText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0A4D68",
  },
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    gap: 16,
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  goalCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  goalName: {
    fontSize: 16,
    fontWeight: "700",
  },
  goalMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  targetYearBadge: {
    backgroundColor: "#0A4D6815",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  targetYearText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0A4D68",
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 6,
  },
  metaItem: {
    flex: 1,
  },
  metaLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  tenureBar: {
    height: 4,
    borderRadius: 2,
    marginBottom: 14,
  },
  tenureFill: {
    height: 4,
    borderRadius: 2,
  },
  sectionBlock: {
    borderLeftWidth: 3,
    paddingLeft: 10,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  triRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  triCell: {
    flex: 1,
  },
  triCellCenter: {
    alignItems: "center",
  },
  triCellLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  triCellValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  totalsCard: {
    borderRadius: 16,
    padding: 16,
    marginTop: 4,
    marginBottom: 16,
  },
  totalsHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  totalsTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 10,
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  totalsLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(255,255,255,0.7)",
  },
  totalsValue: {
    fontSize: 15,
    fontWeight: "700",
    color: "#fff",
  },
  totalsSectionTitle: {
    marginBottom: 8,
  },
  totalsSectionTitleText: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(255,255,255,0.5)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  totalsTriRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  totalsTriCell: {
    flex: 1,
  },
  totalsCellLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.6)",
    marginBottom: 2,
  },
  totalsCellValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#fff",
  },
});

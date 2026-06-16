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
import { useNavigation } from "@react-navigation/native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useTheme } from "@/hooks/useTheme";
import { getApiUrl } from "@/lib/query-client";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";

function parseNum(v: any): number {
  if (!v) return 0;
  const n = parseFloat(String(v).replace(/,/g, ""));
  return isNaN(n) ? 0 : n;
}

function formatRupees(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 10000000) return `${sign}${(abs / 10000000).toFixed(4)} Cr`;
  if (abs >= 100000) return `${sign}${(abs / 100000).toFixed(4)} L`;
  return val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

const GOAL_ICON_MAP: Record<string, { icon: string; bg: string; color: string }> = {
  "1": { icon: "book-open", bg: "#E0F2FE", color: "#0284C7" },
  "2": { icon: "heart", bg: "#FCE7F3", color: "#DB2777" },
  "3": { icon: "sunset", bg: "#FEF3C7", color: "#D97706" },
  "4_1": { icon: "truck", bg: "#DBEAFE", color: "#2563EB" },
  "4_2": { icon: "home", bg: "#D1FAE5", color: "#059669" },
  "4_3": { icon: "globe", bg: "#EDE9FE", color: "#7C3AED" },
  "4_4": { icon: "star", bg: "#FEF3C7", color: "#D97706" },
  "4_5": { icon: "target", bg: "#F1F5F9", color: "#475569" },
  "4": { icon: "trending-up", bg: "#D1FAE5", color: "#059669" },
  default: { icon: "target", bg: "#F1F5F9", color: "#475569" },
};

function getGoalVisual(goalType: string | number | undefined, goalItem: string | number | undefined) {
  const gt = String(goalType || "");
  const gi = String(goalItem || "");
  if (gt === "4" && gi) {
    return GOAL_ICON_MAP[`${gt}_${gi}`] || GOAL_ICON_MAP["4"];
  }
  return GOAL_ICON_MAP[gt] || GOAL_ICON_MAP["default"];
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

function getGoalItemLabel(goalType: string | number | undefined, goalItem: string | number | undefined): string {
  const gt = String(goalType || "");
  if (gt !== "4") return getGoalTypeLabel(goalType);
  switch (String(goalItem || "")) {
    case "1": return "Car Planning";
    case "2": return "Home Planning";
    case "3": return "Vacation Planning";
    case "4": return "Celebration";
    default: return "Wealth Building";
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
  goalTypeRaw: string;
  goalItemRaw: string;
  investor: string;
  targetYear: number;
  totalYears: number;
  completedTenure: number;
  targetAmount: number;
  totalRequirement: number;
  annualContribTarget: number;
  annualContribActual: number;
  annualContribDeficit: number;
  fundValueTarget: number;
  fundValueActual: number;
  fundValueDeficit: number;
  achievedPct: number;
}

export default function GoalTrackerScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { selectedMemberId, selectedMemberName } = useFamily();
  const navigation = useNavigation<any>();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();

  const { data: goalsData, isLoading: goalsLoading } = useQuery<any>({
    queryKey: ["/api/goals", user?.usr, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/goals", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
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

  const { data: trackingData, isLoading: trackingLoading } = useQuery<any>({
    queryKey: ["/api/goals/tracking", user?.usr, selectedMemberId, gidList.join(",")],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || gidList.length === 0) return null;
      const url = new URL("/api/goals/tracking", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("gids", gidList.join(","));
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr && gidList.length > 0,
    staleTime: 30 * 60 * 1000,
  });

  const trackerData = useMemo<GoalTrackerData[]>(() => {
    const goals = goalsData?.goals || [];
    if (goals.length === 0) return [];

    const tracking = trackingData?.tracking || {};
    const investorName = user?.invname || "Client";

    return goals.map((goal: any) => {
      const gid = goal.gid;
      const goalName = String(goal.goalname || goal.goal_name || goal.name || "Goal");
      const goalType = getGoalTypeLabel(goal.goal_type);
      const goalTypeRaw = String(goal.goal_type || "");
      const goalItemRaw = String(goal.goal_item || "");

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
      const totalRequirement = netFutureValue;

      const gt = tracking[gid] || { annualContrTarget: 0, annualContrActual: 0, annualValueTarget: 0, annualValueActual: 0 };
      const annualContribTarget = gt.annualContrTarget;
      const annualContribActual = gt.annualContrActual;
      const annualContribDeficit = annualContribActual - annualContribTarget;
      const fundValueTarget = gt.annualValueTarget;
      const fundValueActual = gt.annualValueActual;
      const fundValueDeficit = fundValueActual - fundValueTarget;

      const achievedPct = totalRequirement > 0 ? Math.min(100, (fundValueActual / totalRequirement) * 100) : 0;

      return {
        gid,
        goalName,
        goalType,
        goalTypeRaw,
        goalItemRaw,
        investor: investorName,
        targetYear: targetYearRaw,
        totalYears: Math.round(totalYears),
        completedTenure,
        targetAmount: netFutureValue,
        totalRequirement,
        annualContribTarget,
        annualContribActual,
        annualContribDeficit,
        fundValueTarget,
        fundValueActual,
        fundValueDeficit,
        achievedPct,
      };
    });
  }, [goalsData, trackingData, user]);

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

  const isLoading = goalsLoading || trackingLoading;
  const finYear = getCurrentFY();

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
      <View style={[styles.investorHeader, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Feather name="user" size={18} color="#0A4D68" />
        <ThemedText style={[styles.investorHeaderText, { color: theme.text }]}>
          {selectedMemberName || user?.invname || "Client"}
        </ThemedText>
      </View>

      <View style={styles.fyHeader}>
        <Feather name="calendar" size={16} color="#0A4D68" />
        <ThemedText style={[styles.fyHeaderText, { color: theme.text }]}>Goal Tracking FY {finYear}</ThemedText>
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
        <View style={styles.timelineContainer}>
          <View style={[styles.timelineLine, { backgroundColor: "#D1D5DB" }]} />

          {trackerData.map((goal) => {
            const achievedColor = goal.achievedPct >= 50 ? "#22C55E" : goal.achievedPct >= 10 ? "#E5A525" : "#0A4D68";
            const goalLabel = getGoalItemLabel(goal.goalTypeRaw, goal.goalItemRaw);
            const visual = getGoalVisual(goal.goalTypeRaw, goal.goalItemRaw);

            return (
              <View key={goal.gid} style={styles.timelineItem}>
                <View style={styles.timelineDotContainer}>
                  <View style={[styles.timelineDot, { borderColor: achievedColor }]}>
                    <View style={[styles.timelineDotInner, { backgroundColor: achievedColor }]} />
                  </View>
                </View>

                <View style={[styles.goalCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <View style={styles.cardTopRow}>
                    <ThemedText style={[styles.yearLabel, { color: theme.textSecondary }]}>
                      {goal.totalYears > 0 ? `${goal.totalYears} Yrs` : ""}{goal.totalYears > 0 && goal.targetYear > 0 ? ", " : ""}{goal.targetYear > 0 ? goal.targetYear : ""}
                    </ThemedText>
                  </View>

                  <Pressable onPress={() => navigation.navigate("MainTabs", { screen: "Targets" })}>
                    <ThemedText style={[styles.goalTitle, { color: "#0A4D68" }]} numberOfLines={2}>
                      {goalLabel} - {goal.goalName}  <Feather name="external-link" size={13} color="#0A4D68" />
                    </ThemedText>
                  </Pressable>

                  <View style={styles.iconInfoRow}>
                    <View style={[styles.iconCircle, { backgroundColor: visual.bg }]}>
                      <Feather name={visual.icon as any} size={28} color={visual.color} />
                    </View>

                    <View style={styles.infoBlock}>
                      <View style={styles.infoLine}>
                        <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>Total Goal Target:</ThemedText>
                        <ThemedText style={[styles.infoValue, { color: theme.text }]}>
                          {"\u20B9"}{formatRupees(goal.targetAmount)}
                        </ThemedText>
                      </View>
                      {goal.targetYear > 0 ? (
                        <ThemedText style={[styles.byYearLabel, { color: theme.textSecondary }]}>
                          by the Year {goal.targetYear}
                        </ThemedText>
                      ) : null}
                    </View>
                  </View>

                  <View style={[styles.fySectionDivider, { backgroundColor: theme.border }]} />

                  <ThemedText style={[styles.fySectionTitle, { color: "#0A4D68" }]}>Annual Contribution Required</ThemedText>
                  <View style={styles.fyMetricRow}>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>Target</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: theme.text }]}>
                        {"\u20B9"}{formatRupees(goal.annualContribTarget)}
                      </ThemedText>
                    </View>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>Actual</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: goal.annualContribActual > 0 ? "#22C55E" : theme.text }]}>
                        {"\u20B9"}{formatRupees(goal.annualContribActual)}
                      </ThemedText>
                    </View>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>{goal.annualContribDeficit >= 0 ? "Surplus" : "Deficit"}</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: goal.annualContribDeficit >= 0 ? "#22C55E" : "#E63946" }]}>
                        {"\u20B9"}{formatRupees(Math.abs(goal.annualContribDeficit))}
                      </ThemedText>
                    </View>
                  </View>

                  <ThemedText style={[styles.fySectionTitle, { color: "#0A4D68", marginTop: 10 }]}>Annual Fund Value Status</ThemedText>
                  <View style={styles.fyMetricRow}>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>Target</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: theme.text }]}>
                        {"\u20B9"}{formatRupees(goal.fundValueTarget)}
                      </ThemedText>
                    </View>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>Actual</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: goal.fundValueActual > 0 ? "#22C55E" : theme.text }]}>
                        {"\u20B9"}{formatRupees(goal.fundValueActual)}
                      </ThemedText>
                    </View>
                    <View style={styles.fyMetricCell}>
                      <ThemedText style={[styles.fyMetricLabel, { color: theme.textSecondary }]}>{goal.fundValueDeficit >= 0 ? "Surplus" : "Deficit"}</ThemedText>
                      <ThemedText style={[styles.fyMetricValue, { color: goal.fundValueDeficit >= 0 ? "#22C55E" : "#E63946" }]}>
                        {"\u20B9"}{formatRupees(Math.abs(goal.fundValueDeficit))}
                      </ThemedText>
                    </View>
                  </View>
                </View>
              </View>
            );
          })}

          <View style={styles.timelineItem}>
            <View style={styles.timelineDotContainer}>
              <View style={[styles.timelineDot, { borderColor: "#0A4D68" }]}>
                <Feather name="bar-chart-2" size={10} color="#0A4D68" />
              </View>
            </View>

            <View style={[styles.summaryCard, { backgroundColor: "#0A4D68" }]}>
              <Text style={styles.summaryTitle}>Consolidated Summary</Text>
              <Text style={styles.summarySubtitle}>FY {finYear}</Text>

              <View style={[styles.summaryDivider, { backgroundColor: "rgba(255,255,255,0.15)" }]} />

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Total Goal Target (All Goals)</Text>
                <Text style={styles.summaryValue}>{"\u20B9"}{formatRupees(totals.totalRequirement)}</Text>
              </View>

              <View style={[styles.summaryDivider, { backgroundColor: "rgba(255,255,255,0.1)" }]} />

              <Text style={styles.summarySectionHead}>Annual Contribution</Text>
              <View style={styles.summaryTriRow}>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>Target</Text>
                  <Text style={styles.summaryTriValue}>{"\u20B9"}{formatRupees(totals.annualContribTarget)}</Text>
                </View>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>Actual</Text>
                  <Text style={styles.summaryTriValue}>{"\u20B9"}{formatRupees(totals.annualContribActual)}</Text>
                </View>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>{totals.annualContribDeficit >= 0 ? "Surplus" : "Deficit"}</Text>
                  <Text style={[styles.summaryTriValue, { color: totals.annualContribDeficit >= 0 ? "#86EFAC" : "#FCA5A5" }]}>
                    {totals.annualContribDeficit >= 0 ? "+" : ""}{"\u20B9"}{formatRupees(Math.abs(totals.annualContribDeficit))}
                  </Text>
                </View>
              </View>

              <Text style={styles.summarySectionHead}>Fund Value Status</Text>
              <View style={styles.summaryTriRow}>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>Target</Text>
                  <Text style={styles.summaryTriValue}>{"\u20B9"}{formatRupees(totals.fundValueTarget)}</Text>
                </View>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>Actual</Text>
                  <Text style={styles.summaryTriValue}>{"\u20B9"}{formatRupees(totals.fundValueActual)}</Text>
                </View>
                <View style={styles.summaryTriCell}>
                  <Text style={styles.summaryTriLabel}>{totals.fundValueDeficit >= 0 ? "Surplus" : "Deficit"}</Text>
                  <Text style={[styles.summaryTriValue, { color: totals.fundValueDeficit >= 0 ? "#86EFAC" : "#FCA5A5" }]}>
                    {totals.fundValueDeficit >= 0 ? "+" : ""}{"\u20B9"}{formatRupees(Math.abs(totals.fundValueDeficit))}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  investorHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  investorHeaderText: {
    fontSize: 15,
    fontWeight: '600' as const,
  },
  fyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingVertical: 8,
  },
  fyHeaderText: {
    fontSize: 17,
    fontWeight: "700",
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
  timelineContainer: {
    position: "relative",
    paddingLeft: 20,
  },
  timelineLine: {
    position: "absolute",
    left: 8,
    top: 10,
    bottom: 10,
    width: 2,
    borderRadius: 1,
  },
  timelineItem: {
    flexDirection: "row",
    marginBottom: 16,
    position: "relative",
  },
  timelineDotContainer: {
    position: "absolute",
    left: -20,
    top: 14,
    width: 18,
    height: 18,
    zIndex: 2,
  },
  timelineDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  timelineDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  goalCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  cardTopRow: {
    marginBottom: 2,
  },
  yearLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  goalTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    lineHeight: 22,
  },
  iconInfoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  infoBlock: {
    flex: 1,
    paddingTop: 2,
  },
  infoLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  infoValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  byYearLabel: {
    fontSize: 11,
    fontStyle: "italic",
    marginTop: -2,
    marginBottom: 2,
  },
  fySectionDivider: {
    height: 1,
    marginVertical: 10,
  },
  fySectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  fyMetricRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  fyMetricCell: {
    flex: 1,
    alignItems: "center",
  },
  fyMetricLabel: {
    fontSize: 10,
    fontWeight: "500",
    marginBottom: 2,
  },
  fyMetricValue: {
    fontSize: 12,
    fontWeight: "700",
  },
  summaryCard: {
    flex: 1,
    borderRadius: 14,
    padding: 16,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#fff",
  },
  summarySubtitle: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(255,255,255,0.6)",
    marginTop: 2,
  },
  summaryDivider: {
    height: 1,
    marginVertical: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: "500",
    color: "rgba(255,255,255,0.7)",
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#fff",
  },
  summarySectionHead: {
    fontSize: 11,
    fontWeight: "700",
    color: "rgba(255,255,255,0.5)",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 4,
  },
  summaryTriRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  summaryTriCell: {
    flex: 1,
  },
  summaryTriLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.6)",
    marginBottom: 2,
  },
  summaryTriValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#fff",
  },
});

import React, { useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Image,
} from "react-native";
import type { ImageSourcePropType } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { getApiUrl } from "@/lib/query-client";
import { Spacing } from "@/constants/theme";
import ThemedText from "@/components/ThemedText";

import goalEducation from "../assets/images/goal-education.png";
import goalMarriage from "../assets/images/goal-marriage.png";
import goalRetirement from "../assets/images/goal-retirement.png";
import goalCar from "../assets/images/goal-car.png";
import goalHome from "../assets/images/goal-home.png";
import goalVacation from "../assets/images/goal-vacation.png";
import goalCelebration from "../assets/images/goal-celebration.png";
import goalWealth from "../assets/images/goal-wealth.png";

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
  return val.toFixed(0);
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

function getGoalIcon(goalType: string | number | undefined, goalItem: string | number | undefined): ImageSourcePropType {
  const gt = String(goalType);
  const gi = String(goalItem || "");
  switch (gt) {
    case "1": return goalEducation;
    case "2": return goalMarriage;
    case "3": return goalRetirement;
    case "4":
      switch (gi) {
        case "1": return goalCar;
        case "2": return goalHome;
        case "3": return goalVacation;
        case "4": return goalCelebration;
        default: return goalWealth;
      }
    default: return goalWealth;
  }
}

function getGoalItemLabel(goalType: string | number | undefined, goalItem: string | number | undefined): string {
  const gt = String(goalType);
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

          {trackerData.map((goal, index) => {
            const achievedColor = goal.achievedPct >= 50 ? "#22C55E" : goal.achievedPct >= 10 ? "#E5A525" : "#0A4D68";
            const goalLabel = getGoalItemLabel(goal.goalTypeRaw, goal.goalItemRaw);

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
                      {goal.totalYears > 0 ? `${goal.totalYears} Yrs, ` : ""}{goal.targetYear}
                    </ThemedText>
                  </View>

                  <ThemedText style={[styles.goalTitle, { color: theme.text }]} numberOfLines={2}>
                    {goalLabel} - {goal.goalName}
                  </ThemedText>

                  <View style={styles.iconInfoRow}>
                    <View style={[styles.iconCircle, { borderColor: theme.border }]}>
                      <Image
                        source={getGoalIcon(goal.goalTypeRaw, goal.goalItemRaw)}
                        style={styles.iconImage}
                        resizeMode="cover"
                      />
                    </View>

                    <View style={styles.infoBlock}>
                      <View style={styles.infoLine}>
                        <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>Target:</ThemedText>
                        <ThemedText style={[styles.infoValue, { color: theme.text }]}>
                          {"\u20B9"}{formatRupees(goal.targetAmount)}
                        </ThemedText>
                      </View>
                      <View style={styles.infoLine}>
                        <ThemedText style={[styles.infoLabel, { color: theme.textSecondary }]}>Achieved:</ThemedText>
                        <ThemedText style={[styles.infoValue, { color: achievedColor }]}>
                          {"\u20B9"}{formatRupees(goal.fundValueActual)}
                        </ThemedText>
                      </View>
                      <ThemedText style={[styles.achievedPct, { color: achievedColor }]}>
                        {goal.achievedPct.toFixed(2)}% Achieved
                      </ThemedText>

                      <View style={[styles.progressBarBg, { backgroundColor: theme.border }]}>
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              width: `${Math.min(100, goal.achievedPct)}%`,
                              backgroundColor: achievedColor,
                            },
                          ]}
                        />
                      </View>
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
                <Text style={styles.summaryLabel}>Total Requirement</Text>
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
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    overflow: "hidden",
  },
  iconImage: {
    width: "100%",
    height: "100%",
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
  achievedPct: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    marginBottom: 6,
  },
  progressBarBg: {
    height: 5,
    borderRadius: 3,
  },
  progressBarFill: {
    height: 5,
    borderRadius: 3,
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

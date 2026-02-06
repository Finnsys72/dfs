import React, { useState, useMemo } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  Dimensions,
  Linking,
} from "react-native";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import Svg, { Rect, Text as SvgText, Line } from "react-native-svg";

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getApiUrl } from "@/lib/query-client";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

const SCREEN_WIDTH = Dimensions.get("window").width;
const CHART_PADDING_LEFT = 60;
const CHART_PADDING_RIGHT = 20;
const CHART_PADDING_TOP = 20;
const CHART_PADDING_BOTTOM = 50;

type GoalData = {
  goalname?: string;
  goal_name?: string;
  name?: string;
  goalamt?: string | number;
  goal_amount?: string | number;
  amount?: string | number;
  target_amount?: string | number;
  goalyear?: string | number;
  goal_year?: string | number;
  year?: string | number;
  target_year?: string | number;
  goalid?: string | number;
  goal_id?: string | number;
  id?: string | number;
  current_value?: string | number;
  currentvalue?: string | number;
  sip_required?: string | number;
  sipreq?: string | number;
  monthly_sip?: string | number;
};

function parseGoalName(goal: GoalData): string {
  return String(goal.goalname || goal.goal_name || goal.name || "Goal");
}

function parseGoalAmount(goal: GoalData): number {
  const val = goal.goalamt || goal.goal_amount || goal.amount || goal.target_amount || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  return isNaN(num) ? 0 : num;
}

function parseGoalYear(goal: GoalData): number {
  const val = goal.goalyear || goal.goal_year || goal.year || goal.target_year || 0;
  return typeof val === "string" ? parseInt(val, 10) : val;
}

function parseGoalId(goal: GoalData): string {
  return String(goal.goalid || goal.goal_id || goal.id || "");
}

function parseCurrentValue(goal: GoalData): number {
  const val = goal.current_value || goal.currentvalue || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  return isNaN(num) ? 0 : num;
}

function parseSipRequired(goal: GoalData): number {
  const val = goal.sip_required || goal.sipreq || goal.monthly_sip || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  return isNaN(num) ? 0 : num;
}

function formatAmount(value: number): string {
  if (value >= 10000000) {
    return `${(value / 10000000).toFixed(2)} Cr`;
  } else if (value >= 100000) {
    return `${(value / 100000).toFixed(2)} L`;
  } else if (value >= 1000) {
    return `${(value / 1000).toFixed(1)} K`;
  }
  return value.toFixed(0);
}

function formatAmountFull(value: number): string {
  if (value >= 10000000) {
    return `\u20B9${(value / 10000000).toFixed(2)} Cr`;
  } else if (value >= 100000) {
    return `\u20B9${(value / 100000).toFixed(2)} L`;
  } else if (value >= 1000) {
    return `\u20B9${(value / 1000).toFixed(1)} K`;
  }
  return `\u20B9${value.toFixed(0)}`;
}

const GOAL_COLORS = [
  "#0A4D68",
  "#00C896",
  "#E5A525",
  "#3B82F6",
  "#8B5CF6",
  "#EF4444",
  "#06B6D4",
  "#EC4899",
  "#14B8A6",
  "#F97316",
];

function BarChart({ goals }: { goals: GoalData[] }) {
  const { theme } = useTheme();
  const chartWidth = SCREEN_WIDTH - Spacing.lg * 2;
  const chartHeight = 280;
  const drawWidth = chartWidth - CHART_PADDING_LEFT - CHART_PADDING_RIGHT;
  const drawHeight = chartHeight - CHART_PADDING_TOP - CHART_PADDING_BOTTOM;

  const sortedGoals = useMemo(() => {
    return [...goals]
      .map((g, i) => ({
        name: parseGoalName(g),
        amount: parseGoalAmount(g),
        year: parseGoalYear(g),
        color: GOAL_COLORS[i % GOAL_COLORS.length],
      }))
      .sort((a, b) => a.year - b.year);
  }, [goals]);

  if (sortedGoals.length === 0) return null;

  const maxAmount = Math.max(...sortedGoals.map((g) => g.amount), 1);
  const barWidth = Math.min(
    40,
    Math.max(16, (drawWidth - sortedGoals.length * 8) / sortedGoals.length)
  );
  const totalBarSpace = sortedGoals.length * barWidth + (sortedGoals.length - 1) * 8;
  const startX = CHART_PADDING_LEFT + (drawWidth - totalBarSpace) / 2;

  const gridLines = 5;
  const gridValues = Array.from({ length: gridLines + 1 }, (_, i) =>
    Math.round((maxAmount / gridLines) * i)
  );

  return (
    <View style={[styles.chartContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
        Target Goals Overview
      </ThemedText>
      <Svg width={chartWidth} height={chartHeight}>
        {gridValues.map((val, i) => {
          const y =
            CHART_PADDING_TOP + drawHeight - (val / maxAmount) * drawHeight;
          return (
            <React.Fragment key={`grid-${i}`}>
              <Line
                x1={CHART_PADDING_LEFT}
                y1={y}
                x2={chartWidth - CHART_PADDING_RIGHT}
                y2={y}
                stroke={theme.border}
                strokeWidth={0.5}
                strokeDasharray="4,4"
              />
              <SvgText
                x={CHART_PADDING_LEFT - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={10}
                fill={theme.textSecondary}
              >
                {formatAmount(val)}
              </SvgText>
            </React.Fragment>
          );
        })}

        <Line
          x1={CHART_PADDING_LEFT}
          y1={CHART_PADDING_TOP + drawHeight}
          x2={chartWidth - CHART_PADDING_RIGHT}
          y2={CHART_PADDING_TOP + drawHeight}
          stroke={theme.border}
          strokeWidth={1}
        />

        {sortedGoals.map((goal, index) => {
          const barHeight = (goal.amount / maxAmount) * drawHeight;
          const x = startX + index * (barWidth + 8);
          const y = CHART_PADDING_TOP + drawHeight - barHeight;

          return (
            <React.Fragment key={`bar-${index}`}>
              <Rect
                x={x}
                y={y}
                width={barWidth}
                height={barHeight}
                rx={4}
                ry={4}
                fill={goal.color}
                opacity={0.85}
              />
              <SvgText
                x={x + barWidth / 2}
                y={y - 6}
                textAnchor="middle"
                fontSize={9}
                fontWeight="600"
                fill={goal.color}
              >
                {formatAmount(goal.amount)}
              </SvgText>
              <SvgText
                x={x + barWidth / 2}
                y={CHART_PADDING_TOP + drawHeight + 14}
                textAnchor="middle"
                fontSize={9}
                fill={theme.textSecondary}
              >
                {goal.year > 0 ? String(goal.year) : "TBD"}
              </SvgText>
              <SvgText
                x={x + barWidth / 2}
                y={CHART_PADDING_TOP + drawHeight + 28}
                textAnchor="middle"
                fontSize={8}
                fill={theme.textTertiary}
              >
                {goal.name.length > 8 ? goal.name.substring(0, 7) + ".." : goal.name}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

function GoalCard({
  goal,
  index,
}: {
  goal: GoalData;
  index: number;
}) {
  const { theme } = useTheme();
  const name = parseGoalName(goal);
  const amount = parseGoalAmount(goal);
  const year = parseGoalYear(goal);
  const currentValue = parseCurrentValue(goal);
  const sipRequired = parseSipRequired(goal);
  const color = GOAL_COLORS[index % GOAL_COLORS.length];

  const currentYear = new Date().getFullYear();
  const yearsRemaining = year > 0 ? year - currentYear : 0;
  const progress = amount > 0 && currentValue > 0 ? Math.min((currentValue / amount) * 100, 100) : 0;

  return (
    <View
      style={[
        styles.goalCard,
        { backgroundColor: theme.cardBackground, borderColor: theme.border },
      ]}
    >
      <View style={styles.goalCardHeader}>
        <View style={[styles.goalColorDot, { backgroundColor: color }]} />
        <View style={styles.goalCardHeaderText}>
          <ThemedText style={[styles.goalName, { color: theme.text }]}>
            {name}
          </ThemedText>
          {year > 0 ? (
            <ThemedText style={[styles.goalYear, { color: theme.textSecondary }]}>
              Target Year: {year}
              {yearsRemaining > 0 ? ` (${yearsRemaining} yrs away)` : ""}
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.goalAmountContainer}>
          <ThemedText style={[styles.goalAmountLabel, { color: theme.textSecondary }]}>
            Target
          </ThemedText>
          <ThemedText style={[styles.goalAmount, { color: theme.text }]}>
            {formatAmountFull(amount)}
          </ThemedText>
        </View>
      </View>

      {currentValue > 0 || sipRequired > 0 ? (
        <View style={styles.goalCardDetails}>
          {currentValue > 0 ? (
            <View style={styles.goalDetailRow}>
              <ThemedText style={[styles.goalDetailLabel, { color: theme.textSecondary }]}>
                Current Value
              </ThemedText>
              <ThemedText style={[styles.goalDetailValue, { color: "#00C896" }]}>
                {formatAmountFull(currentValue)}
              </ThemedText>
            </View>
          ) : null}
          {sipRequired > 0 ? (
            <View style={styles.goalDetailRow}>
              <ThemedText style={[styles.goalDetailLabel, { color: theme.textSecondary }]}>
                Monthly SIP Required
              </ThemedText>
              <ThemedText style={[styles.goalDetailValue, { color: "#E5A525" }]}>
                {formatAmountFull(sipRequired)}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}

      {progress > 0 ? (
        <View style={styles.progressContainer}>
          <View style={styles.progressLabelRow}>
            <ThemedText style={[styles.progressLabel, { color: theme.textSecondary }]}>
              Progress
            </ThemedText>
            <ThemedText style={[styles.progressPercent, { color: color }]}>
              {progress.toFixed(1)}%
            </ThemedText>
          </View>
          <View style={[styles.progressBar, { backgroundColor: theme.backgroundSecondary }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${progress}%`, backgroundColor: color },
              ]}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function EmptyState({ onCreateGoal }: { onCreateGoal: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View
        style={[
          styles.emptyIconContainer,
          { backgroundColor: theme.backgroundSecondary },
        ]}
      >
        <Feather name="target" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
        No Goals Set Yet
      </ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        Create financial targets to track your progress toward your investment
        goals over the coming years.
      </ThemedText>
      <Pressable
        style={[styles.createButton, { backgroundColor: "#0A4D68" }]}
        onPress={onCreateGoal}
        testID="button-create-first-goal"
      >
        <Feather name="plus" size={18} color="#FFFFFF" />
        <ThemedText style={styles.createButtonText}>Create New Goal</ThemedText>
      </Pressable>
    </View>
  );
}

function extractGoalsArray(data: any): GoalData[] {
  if (!data) return [];

  if (data.goals && Array.isArray(data.goals) && data.goals.length > 0) {
    return data.goals;
  }

  if (data.rawData) {
    const raw = data.rawData;

    if (raw.goals && Array.isArray(raw.goals)) return raw.goals;
    if (raw.goal && Array.isArray(raw.goal)) return raw.goal;
    if (raw.data && Array.isArray(raw.data)) return raw.data;

    const arrayKey = Object.keys(raw).find(
      (k) => k !== "code" && Array.isArray(raw[k]) && raw[k].length > 0
    );
    if (arrayKey) return raw[arrayKey];

    if (raw.code === 1 && typeof raw === "object") {
      const possibleGoals = Object.values(raw).filter(
        (v) => Array.isArray(v)
      ) as GoalData[][];
      if (possibleGoals.length > 0) return possibleGoals[0];
    }
  }

  return [];
}

export default function TargetsScreen() {
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, selectedMemberName, groupId } = useFamily();

  const buildQueryParams = () => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;

    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (
      selectedMemberId !== null &&
      selectedMemberId !== undefined
    ) {
      params.invid = String(selectedMemberId);
    }
    return params;
  };

  const {
    data: goalsData,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["/api/goals", user?.usr, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const params = buildQueryParams();
      const url = new URL("/api/goals", getApiUrl());
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch goals");
      return response.json();
    },
    enabled: !!user?.usr,
    staleTime: 30 * 60 * 1000,
  });

  const goals = useMemo(() => extractGoalsArray(goalsData), [goalsData]);

  const displayName = useMemo(() => {
    if (!selectedMemberName) return user?.invname || "Client";
    const name = selectedMemberName
      .replace(/\s*\(GH\)\s*$/, "")
      .replace(/\s*\(Member\)\s*$/, "")
      .replace(/\s*\(Consolidated\)\s*$/, "")
      .trim();
    return name || user?.invname || "Client";
  }, [selectedMemberName, user?.invname]);

  const handleCreateGoal = () => {
    const url = "https://www.honeymoneydhani.com";
    Linking.openURL(url).catch(() => {});
  };

  const totalTargetValue = useMemo(() => {
    return goals.reduce((sum, g) => sum + parseGoalAmount(g), 0);
  }, [goals]);

  if (isLoading) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0A4D68" />
          <ThemedText
            style={[styles.loadingText, { color: theme.textSecondary }]}
          >
            Loading your financial targets...
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: "#FEF2F2",
                borderColor: "#FCA5A5",
              },
            ]}
          >
            <Feather name="alert-circle" size={20} color="#EF4444" />
            <ThemedText style={[styles.errorText, { color: "#DC2626" }]}>
              Unable to load financial targets. Please try again later.
            </ThemedText>
          </View>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ThemedText style={[styles.pageHeading, { color: "#0A4D68" }]}>
          Financial Targets for {displayName}
        </ThemedText>

        {goals.length > 0 ? (
          <>
            <View style={styles.summaryRow}>
              <View
                style={[
                  styles.summaryCard,
                  { backgroundColor: theme.cardBackground, borderColor: theme.border },
                ]}
              >
                <ThemedText
                  style={[styles.summaryLabel, { color: theme.textSecondary }]}
                >
                  Total Goals
                </ThemedText>
                <ThemedText style={[styles.summaryValue, { color: "#0A4D68" }]}>
                  {goals.length}
                </ThemedText>
              </View>
              <View
                style={[
                  styles.summaryCard,
                  { backgroundColor: theme.cardBackground, borderColor: theme.border },
                ]}
              >
                <ThemedText
                  style={[styles.summaryLabel, { color: theme.textSecondary }]}
                >
                  Total Target
                </ThemedText>
                <ThemedText style={[styles.summaryValue, { color: "#00C896" }]}>
                  {formatAmountFull(totalTargetValue)}
                </ThemedText>
              </View>
            </View>

            <BarChart goals={goals} />

            <ThemedText
              style={[styles.sectionTitle, { color: theme.text }]}
            >
              Your Goals
            </ThemedText>
            {goals.map((goal, index) => (
              <GoalCard key={parseGoalId(goal) || index} goal={goal} index={index} />
            ))}

            <Pressable
              style={[styles.createButtonOutline, { borderColor: "#0A4D68" }]}
              onPress={handleCreateGoal}
              testID="button-create-new-goal"
            >
              <Feather name="plus" size={18} color="#0A4D68" />
              <ThemedText style={[styles.createButtonOutlineText, { color: "#0A4D68" }]}>
                Create New Goal
              </ThemedText>
            </Pressable>
          </>
        ) : (
          <EmptyState onCreateGoal={handleCreateGoal} />
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
  },
  loadingText: {
    ...Typography.caption,
    marginTop: Spacing.md,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  errorText: {
    ...Typography.caption,
    flex: 1,
  },
  pageHeading: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: Spacing.lg,
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  summaryCard: {
    flex: 1,
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
  },
  summaryLabel: {
    ...Typography.small,
    marginBottom: Spacing.xs,
  },
  summaryValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  chartContainer: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  chartTitle: {
    ...Typography.caption,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  sectionTitle: {
    ...Typography.h4,
    marginBottom: Spacing.md,
  },
  goalCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  goalCardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  goalColorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
    marginRight: Spacing.sm,
  },
  goalCardHeaderText: {
    flex: 1,
  },
  goalName: {
    ...Typography.h4,
  },
  goalYear: {
    ...Typography.small,
    marginTop: 2,
  },
  goalAmountContainer: {
    alignItems: "flex-end",
  },
  goalAmountLabel: {
    ...Typography.small,
  },
  goalAmount: {
    fontSize: 16,
    fontWeight: "700",
  },
  goalCardDetails: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  goalDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  goalDetailLabel: {
    ...Typography.small,
  },
  goalDetailValue: {
    ...Typography.caption,
    fontWeight: "600",
  },
  progressContainer: {
    marginTop: Spacing.md,
  },
  progressLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  progressLabel: {
    ...Typography.small,
  },
  progressPercent: {
    ...Typography.small,
    fontWeight: "600",
  },
  progressBar: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
    paddingTop: Spacing["5xl"],
  },
  emptyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  emptyTitle: {
    ...Typography.h3,
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
    marginBottom: Spacing["2xl"],
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing["2xl"],
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  createButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  createButtonOutline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
    marginTop: Spacing.sm,
  },
  createButtonOutlineText: {
    fontSize: 15,
    fontWeight: "600",
  },
});

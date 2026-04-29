import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  Dimensions,
  LayoutAnimation,
  Platform,
  UIManager,
  Modal,
  TextInput,
  FlatList,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import Svg, { Rect, Text as SvgText, Line } from "react-native-svg";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

const SCREEN_WIDTH = Dimensions.get("window").width;
const CHART_PADDING_LEFT = 100;
const CHART_PADDING_RIGHT = 20;
const CHART_PADDING_TOP = 20;
const CHART_PADDING_BOTTOM = 50;

type GoalData = {
  gid?: string;
  goalname?: string;
  goal_name?: string;
  name?: string;
  goalamt?: string | number;
  goal_amount?: string | number;
  goal_cost?: string | number;
  amount?: string | number;
  target_amount?: string | number;
  goalyear?: string | number;
  goal_year?: string | number;
  goal_years?: string | number;
  year?: string | number;
  target_year?: string | number;
  target_date?: string;
  start_date?: string;
  goalid?: string | number;
  goal_id?: string | number;
  id?: string | number;
  current_value?: string | number;
  currentvalue?: string | number;
  savings?: string | number;
  future_value_savings?: string | number;
  sip_required?: string | number;
  sipreq?: string | number;
  monthly_sip?: string | number;
  monthly_invest?: string | number;
  annual_invest?: string | number;
  lumpsum_invest?: string | number;
  future_value_cost?: string | number;
  net_future_value?: string | number;
  inflation_rate?: string | number;
  roi?: string | number;
  child_name?: string;
  child_age?: string | number;
  goal_type?: string | number;
  goal_item?: string | number;
  goal_mapped?: string | number;
  roi_post_retirement?: string | number;
  life_exp?: string | number;
  [key: string]: any;
};

function parseGoalName(goal: GoalData): string {
  return String(goal.goalname || goal.goal_name || goal.name || "Goal");
}

function parseGoalAmount(goal: GoalData): number {
  const val = goal.future_value_cost || goal.net_future_value || goal.goalamt || goal.goal_amount || goal.goal_cost || goal.amount || goal.target_amount || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  if (isNaN(num)) return 0;
  return num;
}

function parseGoalCostInLakhs(goal: GoalData): number {
  const val = goal.goal_cost || goal.goalamt || goal.goal_amount || goal.amount || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  return isNaN(num) ? 0 : num;
}

function parseGoalYear(goal: GoalData): number {
  if (goal.target_date) {
    const match = String(goal.target_date).match(/(\d{4})/);
    if (match) return parseInt(match[1], 10);
  }
  const val = goal.goalyear || goal.goal_year || goal.goal_years || goal.year || goal.target_year || 0;
  const num = typeof val === "string" ? parseInt(val, 10) : val;
  if (num > 0 && num < 100) {
    return new Date().getFullYear() + num;
  }
  return num;
}

function parseGoalId(goal: GoalData): string {
  return String(goal.gid || goal.goalid || goal.goal_id || goal.id || "");
}

function parseCurrentValue(goal: GoalData): number {
  const val = goal.current_value || goal.currentvalue || goal.savings || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  if (isNaN(num)) return 0;
  return num;
}

function parseSipRequired(goal: GoalData): number {
  const val = goal.monthly_invest || goal.sip_required || goal.sipreq || goal.monthly_sip || 0;
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
  if (isNaN(num)) return 0;
  return num;
}

function formatAmount(value: number): string {
  if (value === 0) return "0";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100) return `${sign}${(abs / 100).toFixed(2)} Cr`;
  if (abs >= 1) return `${sign}${abs.toFixed(2)} L`;
  if (abs >= 0.01) return `${sign}${(abs * 100).toFixed(2)} K`;
  return `${sign}${formatIndianNumber(Math.round(abs * 100000))}`;
}

function formatAmountFull(value: number): string {
  if (value === 0) return "\u20B90";
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100) return `${sign}\u20B9${(abs / 100).toFixed(2)} Cr`;
  if (abs >= 1) return `${sign}\u20B9${abs.toFixed(2)} L`;
  if (abs >= 0.01) return `${sign}\u20B9${(abs * 100).toFixed(2)} K`;
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs * 100000))}`;
}

function formatIndianNumber(num: number): string {
  const str = Math.abs(Math.round(num)).toString();
  if (str.length <= 3) return (num < 0 ? "-" : "") + str;
  const lastThree = str.substring(str.length - 3);
  const remaining = str.substring(0, str.length - 3);
  const formatted = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (num < 0 ? "-" : "") + formatted + "," + lastThree;
}

const GOAL_COLORS = [
  "#0A4D68", "#00C896", "#E5A525", "#3B82F6", "#8B5CF6",
  "#EF4444", "#06B6D4", "#EC4899", "#14B8A6", "#F97316",
];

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

function formatRupeesCompact(rupees: number): string {
  if (rupees === 0) return "\u20B90";
  const abs = Math.abs(rupees);
  const sign = rupees < 0 ? "-" : "";
  if (abs >= 10000000) return `${sign}\u20B9${(abs / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${sign}\u20B9${(abs / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `${sign}\u20B9${(abs / 1000).toFixed(2)} K`;
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs))}`;
}

function formatLakhsCr(val: string | number | undefined): string {
  if (val === undefined || val === null || val === "") return "-";
  const num = typeof val === "string" ? parseFloat(String(val).replace(/,/g, "")) : val;
  if (isNaN(num)) return "-";
  if (num === 0) return "\u20B90";
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 100) return `${sign}\u20B9${(abs / 100).toFixed(2)} Cr`;
  if (abs >= 1) return `${sign}\u20B9${abs.toFixed(2)} L`;
  if (abs >= 0.01) return `${sign}\u20B9${(abs * 100).toFixed(2)} K`;
  return `${sign}\u20B9${formatIndianNumber(Math.round(abs * 100000))}`;
}

function getGoalTypeLabel(gtp: string | number | undefined): string {
  const t = parseInt(String(gtp || 0));
  switch (t) {
    case 1: return "Child's Education";
    case 2: return "Child's Marriage";
    case 3: return "Retirement";
    case 4: return "Wealth Building";
    default: return "";
  }
}

function getGoalItemLabel(item: string | number | undefined): string {
  const i = parseInt(String(item || 0));
  switch (i) {
    case 1: return "Car";
    case 2: return "Home";
    case 3: return "Vacation";
    case 4: return "Celebration";
    case 5: return "Other";
    default: return "";
  }
}

function getGoalDisplayLabel(goalType: string | number | undefined, goalItem: string | number | undefined): string {
  const gt = String(goalType || "");
  if (gt !== "4") return getGoalTypeLabel(goalType);
  const itemLabel = getGoalItemLabel(goalItem);
  return itemLabel ? `${itemLabel} Planning` : "Wealth Building";
}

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
      .sort((a, b) => b.year - a.year);
  }, [goals]);

  if (sortedGoals.length === 0) return null;

  const maxAmount = Math.max(...sortedGoals.map((g) => g.amount), 1);
  const barWidth = Math.min(40, Math.max(16, (drawWidth - sortedGoals.length * 8) / sortedGoals.length));
  const totalBarSpace = sortedGoals.length * barWidth + (sortedGoals.length - 1) * 8;
  const startX = CHART_PADDING_LEFT + (drawWidth - totalBarSpace) / 2;

  const gridLines = 5;
  const gridValues = Array.from({ length: gridLines + 1 }, (_, i) =>
    Math.round((maxAmount / gridLines) * i)
  );

  return (
    <View style={[styles.chartContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <ThemedText style={[styles.chartTitle, { color: theme.text }]}>Target Goals Overview</ThemedText>
      <Svg width={chartWidth} height={chartHeight}>
        {gridValues.map((val, i) => {
          const y = CHART_PADDING_TOP + drawHeight - (val / maxAmount) * drawHeight;
          return (
            <React.Fragment key={`grid-${i}`}>
              <Line x1={CHART_PADDING_LEFT} y1={y} x2={chartWidth - CHART_PADDING_RIGHT} y2={y} stroke={theme.border} strokeWidth={0.5} strokeDasharray="4,4" />
              <SvgText x={CHART_PADDING_LEFT - 8} y={y + 4} textAnchor="end" fontSize={10} fill={theme.textSecondary}>{formatAmount(val)}</SvgText>
            </React.Fragment>
          );
        })}
        <Line x1={CHART_PADDING_LEFT} y1={CHART_PADDING_TOP + drawHeight} x2={chartWidth - CHART_PADDING_RIGHT} y2={CHART_PADDING_TOP + drawHeight} stroke={theme.border} strokeWidth={1} />
        {sortedGoals.map((goal, index) => {
          const barHeight = (goal.amount / maxAmount) * drawHeight;
          const x = startX + index * (barWidth + 8);
          const y = CHART_PADDING_TOP + drawHeight - barHeight;
          return (
            <React.Fragment key={`bar-${index}`}>
              <Rect x={x} y={y} width={barWidth} height={barHeight} rx={4} ry={4} fill={goal.color} opacity={0.85} />
              <SvgText x={x + barWidth / 2} y={y - 6} textAnchor="middle" fontSize={9} fontWeight="600" fill={goal.color}>{formatAmount(goal.amount)}</SvgText>
              <SvgText x={x + barWidth / 2} y={CHART_PADDING_TOP + drawHeight + 14} textAnchor="middle" fontSize={9} fill={theme.textSecondary}>{goal.year > 0 ? String(goal.year) : "TBD"}</SvgText>
              <SvgText x={x + barWidth / 2} y={CHART_PADDING_TOP + drawHeight + 28} textAnchor="middle" fontSize={8} fill={theme.textTertiary}>{goal.name.length > 8 ? goal.name.substring(0, 7) + ".." : goal.name}</SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

function DetailRow({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  const { theme } = useTheme();
  if (!value || value === "-") return null;
  return (
    <View style={styles.goalDetailRow}>
      <ThemedText style={[styles.goalDetailLabel, { color: theme.textSecondary }]}>{label}</ThemedText>
      <ThemedText style={[styles.goalDetailValue, { color: valueColor || theme.text }]}>{value}</ThemedText>
    </View>
  );
}

function CollapsibleSection({ title, icon, iconColor, children, sectionKey, openKey, onToggle, onOpen }: { title: string; icon: string; iconColor: string; children: React.ReactNode; sectionKey: string; openKey: string | null; onToggle: (key: string | null) => void; onOpen?: () => void }) {
  const { theme } = useTheme();
  const open = openKey === sectionKey;

  const toggle = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (open) {
      onToggle(null);
    } else {
      if (onOpen) onOpen();
      onToggle(sectionKey);
    }
  }, [open, onToggle, sectionKey, onOpen]);

  return (
    <View style={[styles.collapsibleSection, { borderTopColor: theme.border }]}>
      <Pressable onPress={toggle} style={styles.collapsibleHeader}>
        <View style={[styles.collapsibleIconWrap, { backgroundColor: iconColor + "15" }]}>
          <Feather name={icon as any} size={14} color={iconColor} />
        </View>
        <ThemedText style={[styles.collapsibleTitle, { color: theme.text }]}>{title}</ThemedText>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={theme.textSecondary} />
      </Pressable>
      {open ? <View style={styles.collapsibleBody}>{children}</View> : null}
    </View>
  );
}

function TimelineGoalCard({
  goal,
  index,
  usr,
  pwd,
  invid,
  onDelete,
  onEdit,
  onAddSIP,
  onAddLumpsum,
  mappedInvestment,
  onViewMappedSchemes,
}: {
  goal: GoalData;
  index: number;
  usr?: string;
  pwd?: string;
  invid?: string;
  onDelete?: (gid: string) => void;
  onEdit?: (gid: string) => void;
  onAddSIP?: (gid: string, goalName: string) => void;
  onAddLumpsum?: (gid: string, goalName: string) => void;
  mappedInvestment?: { sipTotal: number; corpusTotal: number; holdings: number; reqCorpus?: number };
  onViewMappedSchemes?: (gid: string, goalName: string) => void;
}) {
  const { theme } = useTheme();
  const [detailGoal, setDetailGoal] = useState<GoalData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [detailFetched, setDetailFetched] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);

  const displayGoal = detailGoal || goal;
  const name = parseGoalName(displayGoal);
  const goalId = parseGoalId(goal);
  const amount = parseGoalAmount(displayGoal);
  const year = parseGoalYear(displayGoal);
  const currentValue = parseCurrentValue(displayGoal);
  const sipRequired = parseSipRequired(displayGoal);

  const reqCorpusFromApi = mappedInvestment?.reqCorpus;
  const savingsVal = displayGoal.savings;
  const savingsParsed = typeof savingsVal === "string" ? parseFloat(savingsVal.replace(/,/g, "")) : (savingsVal || 0);
  const reqCorpus = reqCorpusFromApi !== undefined && reqCorpusFromApi !== null ? reqCorpusFromApi : (isNaN(savingsParsed as number) ? 0 : savingsParsed);
  const actualSip = mappedInvestment?.sipTotal || 0;
  const actualCorpus = mappedInvestment?.corpusTotal || 0;
  const sipReqInRupees = sipRequired * 100000;
  const reqCorpusInRupees = (isNaN(reqCorpus as number) ? 0 : (reqCorpus as number)) * 100000;
  const sipDeficitVal = Math.max(0, sipReqInRupees - actualSip);
  const corpusDeficitVal = Math.max(0, reqCorpusInRupees - actualCorpus);

  const currentYear = new Date().getFullYear();
  const yearsRemaining = year > 0 ? year - currentYear : 0;
  const actualCorpusInLakhs = actualCorpus / 100000;
  const achievedValue = actualCorpusInLakhs > 0 ? actualCorpusInLakhs : currentValue;
  const progress = amount > 0 && achievedValue > 0 ? Math.min((achievedValue / amount) * 100, 100) : 0;

  const startDateStr = displayGoal.start_date;
  const targetDateStr = displayGoal.target_date;
  let completedTenure = -1;
  let totalYearsCalc = 0;
  const parseDateStrLocal = (ds: string): Date | null => {
    const parts = ds.match(/(\d{1,2})-(\w{3})-(\d{4})/);
    if (parts) {
      const months: Record<string, number> = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
      const m = months[parts[2].toLowerCase()];
      if (m !== undefined) return new Date(parseInt(parts[3]), m, parseInt(parts[1]));
    }
    const d = new Date(ds);
    return isNaN(d.getTime()) ? null : d;
  };
  if (startDateStr) {
    const startD = parseDateStrLocal(String(startDateStr));
    let targetD: Date | null = null;
    if (targetDateStr) targetD = parseDateStrLocal(String(targetDateStr));
    if (!targetD && year > 0) targetD = new Date(year, 11, 31);
    if (startD && targetD) {
      const now = new Date();
      const totalMs = targetD.getTime() - startD.getTime();
      const elapsedMs = now.getTime() - startD.getTime();
      totalYearsCalc = totalMs / (365.25 * 24 * 60 * 60 * 1000);
      if (totalMs > 0) completedTenure = Math.min(Math.max((elapsedMs / totalMs) * 100, 0), 100);
    }
  }

  const fetchDetailIfNeeded = useCallback(() => {
    if (detailFetched || detailGoal || detailError || !goal.gid || !usr || !pwd) return;
    setDetailFetched(true);
    setLoadingDetail(true);
    const fetchDetail = async () => {
      try {
        const url = new URL(`/api/goals/${goal.gid}`, getApiUrl());
        url.searchParams.set("usr", usr);
        url.searchParams.set("pwd", pwd);
        if (invid && invid !== "0") url.searchParams.set("invid", invid);
        const response = await fetch(url.toString());
        const data = await response.json();
        if (data.success && data.goal) setDetailGoal({ ...goal, ...data.goal });
      } catch {
        setDetailError(true);
      } finally {
        setLoadingDetail(false);
      }
    };
    fetchDetail();
  }, [detailFetched, detailGoal, detailError, goal, usr, pwd, invid]);

  const visual = getGoalVisual(displayGoal.goal_type, displayGoal.goal_item);
  const goalTypeLabel = getGoalTypeLabel(displayGoal.goal_type);
  const goalDisplayLabel = getGoalDisplayLabel(displayGoal.goal_type, displayGoal.goal_item);
  const achievedColor = progress >= 50 ? "#22C55E" : progress >= 10 ? "#E5A525" : "#0A4D68";
  const tenureYears = totalYearsCalc > 0 ? Math.round(totalYearsCalc) : yearsRemaining;

  return (
    <View style={styles.timelineItem}>
      <View style={styles.timelineDotContainer}>
        <View style={[styles.timelineDot, { borderColor: achievedColor }]}>
          <View style={[styles.timelineDotInner, { backgroundColor: achievedColor }]} />
        </View>
      </View>

      <View style={[styles.tlCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.tlCardTopRow}>
          <ThemedText style={[styles.tlYearLabel, { color: theme.textSecondary }]}>
            {tenureYears > 0 ? `${tenureYears} Yrs, ` : ""}{year > 0 ? year : "TBD"}
          </ThemedText>
          <View style={styles.tlActionIcons}>
            {goal.gid ? (
              <Pressable onPress={() => setShowDeleteModal(true)} style={styles.tlIconBtn} testID={`button-delete-goal-${index}`}>
                <Feather name="trash-2" size={14} color="#EF4444" />
              </Pressable>
            ) : null}
          </View>
        </View>

        <ThemedText style={[styles.tlGoalTitle, { color: theme.text }]} numberOfLines={2}>
          {goalDisplayLabel}{goalDisplayLabel !== name ? ` - ${name}` : ""}
        </ThemedText>

        <View style={styles.tlIconInfoRow}>
          <View style={[styles.tlIconCircle, { backgroundColor: visual.bg }]}>
            <Feather name={visual.icon as any} size={28} color={visual.color} />
          </View>
          <View style={styles.tlInfoBlock}>
            <View style={styles.tlInfoLine}>
              <ThemedText style={[styles.tlInfoLabel, { color: theme.textSecondary }]}>Target:</ThemedText>
              <ThemedText style={[styles.tlInfoValue, { color: theme.text }]}>{formatAmountFull(amount)}</ThemedText>
            </View>
            {achievedValue > 0 ? (
              <View style={styles.tlInfoLine}>
                <ThemedText style={[styles.tlInfoLabel, { color: theme.textSecondary }]}>Achieved:</ThemedText>
                <ThemedText style={[styles.tlInfoValue, { color: achievedColor }]}>{formatAmountFull(achievedValue)}</ThemedText>
              </View>
            ) : null}
            <ThemedText style={[styles.tlAchievedPct, { color: achievedColor }]}>
              {progress.toFixed(2)}% Achieved
            </ThemedText>
            <View style={[styles.tlProgressBg, { backgroundColor: theme.border }]}>
              <View style={[styles.tlProgressFill, { width: `${Math.min(100, progress)}%`, backgroundColor: achievedColor }]} />
            </View>
          </View>
        </View>

        {completedTenure >= 0 ? (
          <View style={[styles.tlTenureRow, { borderTopColor: theme.border }]}>
            <View style={styles.tlTenureLabelRow}>
              <ThemedText style={[styles.tlTenureLabel, { color: theme.textSecondary }]}>Tenure Completed</ThemedText>
              <ThemedText style={[styles.tlTenurePct, { color: completedTenure >= 75 ? "#E5A525" : "#0A4D68" }]}>
                {completedTenure.toFixed(1)}%
              </ThemedText>
            </View>
            <View style={[styles.tlProgressBg, { backgroundColor: theme.border }]}>
              <View style={[styles.tlProgressFill, { width: `${completedTenure}%`, backgroundColor: completedTenure >= 75 ? "#E5A525" : "#0A4D68" }]} />
            </View>
          </View>
        ) : null}

        <CollapsibleSection title="Goal Summary" icon="info" iconColor="#3B82F6" sectionKey="summary" openKey={openSection} onToggle={setOpenSection} onOpen={fetchDetailIfNeeded}>
          {loadingDetail ? (
            <View style={{ paddingVertical: 8, alignItems: "center" }}>
              <ActivityIndicator size="small" color="#0A4D68" />
            </View>
          ) : null}
          <DetailRow label="Start Date" value={displayGoal.start_date || "-"} />
          <DetailRow label="Target Date" value={displayGoal.target_date || "-"} />
          {goalTypeLabel ? <DetailRow label="Goal Type" value={goalTypeLabel} /> : null}
          {getGoalItemLabel(displayGoal.goal_item) ? (
            <DetailRow label="Goal Item" value={getGoalItemLabel(displayGoal.goal_item)} />
          ) : null}
          {displayGoal.child_name ? <DetailRow label="Child's Name" value={String(displayGoal.child_name)} /> : null}
          <DetailRow label="Inflation Rate" value={displayGoal.inflation_rate ? `${displayGoal.inflation_rate}%` : "-"} />
          <DetailRow label="Expected Return (ROI)" value={displayGoal.roi ? `${displayGoal.roi}%` : "-"} />
          {displayGoal.roi_post_retirement ? (
            <DetailRow label="Post-Retirement ROI" value={`${displayGoal.roi_post_retirement}%`} />
          ) : null}
          {displayGoal.life_exp ? (
            <DetailRow label="Life Expectancy" value={`${displayGoal.life_exp} years`} />
          ) : null}
          <DetailRow
            label="Scheme Mapping Status"
            value={displayGoal.goal_mapped === "1" || displayGoal.goal_mapped === 1 ? "Mapped" : "Not Mapped"}
            valueColor={displayGoal.goal_mapped === "1" || displayGoal.goal_mapped === 1 ? "#00C896" : "#E5A525"}
          />
        </CollapsibleSection>

        <CollapsibleSection title="The Goal Path" icon="bar-chart-2" iconColor="#E5A525" sectionKey="path" openKey={openSection} onToggle={setOpenSection} onOpen={fetchDetailIfNeeded}>
          {loadingDetail ? (
            <View style={{ paddingVertical: 12, alignItems: "center" }}>
              <ActivityIndicator size="small" color="#0A4D68" />
            </View>
          ) : null}
          <View style={styles.investPlanRow}>
            <View style={styles.investPlanCell}>
              <ThemedText style={[styles.investPlanLabel, { color: theme.textSecondary }]}>Required SIP</ThemedText>
              <ThemedText style={[styles.investPlanValue, { color: "#E5A525" }]}>{formatLakhsCr(displayGoal.monthly_invest)}</ThemedText>
            </View>
            <View style={styles.investPlanOrContainer}>
              <ThemedText style={[styles.investPlanOrText, { color: theme.textSecondary }]}>OR</ThemedText>
            </View>
            <View style={styles.investPlanCell}>
              <ThemedText style={[styles.investPlanLabel, { color: theme.textSecondary }]}>Req Annual</ThemedText>
              <ThemedText style={[styles.investPlanValue, { color: "#00C896" }]}>{formatLakhsCr(displayGoal.annual_invest)}</ThemedText>
            </View>
            <View style={styles.investPlanOrContainer}>
              <ThemedText style={[styles.investPlanOrText, { color: theme.textSecondary }]}>OR</ThemedText>
            </View>
            <View style={styles.investPlanCell}>
              <ThemedText style={[styles.investPlanLabel, { color: theme.textSecondary }]}>Req One Time</ThemedText>
              <ThemedText style={[styles.investPlanValue, { color: "#0A4D68" }]}>{formatLakhsCr(displayGoal.lumpsum_invest)}</ThemedText>
            </View>
          </View>
          <DetailRow label="Total Goal Target" value={formatLakhsCr(displayGoal.net_future_value)} valueColor="#0A4D68" />
          {displayGoal.savings ? (parseFloat(String(displayGoal.savings)) > 0 ? (
            <DetailRow label="Current Savings" value={formatLakhsCr(displayGoal.savings)} valueColor="#00C896" />
          ) : null) : null}
          {displayGoal.future_value_savings ? (parseFloat(String(displayGoal.future_value_savings)) > 0 ? (
            <DetailRow label="Future Value of Savings" value={formatLakhsCr(displayGoal.future_value_savings)} valueColor="#00C896" />
          ) : null) : null}
        </CollapsibleSection>

        <CollapsibleSection title="SIP & Corpus Mapping" icon="link" iconColor="#0A4D68" sectionKey="mapping" openKey={openSection} onToggle={setOpenSection}>
          <View style={styles.mappingGrid}>
            <View style={styles.mappingRow}>
              <View style={styles.mappingCell}>
                <ThemedText style={[styles.mappingLabel, { color: theme.textSecondary }]}>Req Monthly SIP</ThemedText>
                <ThemedText style={[styles.mappingValue, { color: "#E5A525" }]}>{formatLakhsCr(sipRequired)}</ThemedText>
              </View>
              <View style={[styles.mappingDivider, { backgroundColor: theme.border }]} />
              <View style={styles.mappingCell}>
                <ThemedText style={[styles.mappingLabel, { color: theme.textSecondary }]}>Actual Mapped SIP</ThemedText>
                <View style={styles.mappedValueRow}>
                  <ThemedText style={[styles.mappingValue, { color: "#00C896" }]}>{actualSip > 0 ? formatRupeesCompact(actualSip) : "-"}</ThemedText>
                  {actualSip > 0 ? (
                    goalId ? (
                      <Pressable onPress={() => onViewMappedSchemes?.(goalId, name)} testID={`button-view-sip-schemes-${index}`}>
                        <Feather name="eye" size={13} color="#0A4D68" />
                      </Pressable>
                    ) : null
                  ) : null}
                </View>
                {sipDeficitVal > 0 ? (
                  <View style={styles.deficitBadge}>
                    <ThemedText style={styles.deficitText}>Deficit: {formatRupeesCompact(sipDeficitVal)}</ThemedText>
                  </View>
                ) : null}
              </View>
              <Pressable style={styles.mappingAddBtn} onPress={() => goalId ? onAddSIP?.(goalId, name) : undefined} testID={`button-add-sip-${index}`}>
                <Feather name="plus-circle" size={20} color="#0A4D68" />
              </Pressable>
            </View>
            <View style={[styles.mappingRowDivider, { backgroundColor: theme.border }]} />
            <View style={styles.mappingRow}>
              <View style={styles.mappingCell}>
                <ThemedText style={[styles.mappingLabel, { color: theme.textSecondary }]}>Req Starting Corpus</ThemedText>
                <ThemedText style={[styles.mappingValue, { color: "#E5A525" }]}>{formatLakhsCr(reqCorpus)}</ThemedText>
              </View>
              <View style={[styles.mappingDivider, { backgroundColor: theme.border }]} />
              <View style={styles.mappingCell}>
                <ThemedText style={[styles.mappingLabel, { color: theme.textSecondary }]}>Actual Mapped Corpus</ThemedText>
                <View style={styles.mappedValueRow}>
                  <ThemedText style={[styles.mappingValue, { color: "#00C896" }]}>{actualCorpus > 0 ? formatRupeesCompact(actualCorpus) : "-"}</ThemedText>
                  {actualCorpus > 0 ? (
                    goalId ? (
                      <Pressable onPress={() => onViewMappedSchemes?.(goalId, name)} testID={`button-view-corpus-schemes-${index}`}>
                        <Feather name="eye" size={13} color="#0A4D68" />
                      </Pressable>
                    ) : null
                  ) : null}
                </View>
                {corpusDeficitVal > 0 ? (
                  <View style={styles.deficitBadge}>
                    <ThemedText style={styles.deficitText}>Deficit: {formatRupeesCompact(corpusDeficitVal)}</ThemedText>
                  </View>
                ) : null}
              </View>
              {reqCorpusInRupees > 0 ? (
                <Pressable style={styles.mappingAddBtn} onPress={() => goalId ? onAddLumpsum?.(goalId, name) : undefined} testID={`button-add-lumpsum-${index}`}>
                  <Feather name="plus-circle" size={20} color="#0A4D68" />
                </Pressable>
              ) : <View style={{ width: 28 }} />}
            </View>
          </View>
        </CollapsibleSection>
      </View>

      <Modal visible={showDeleteModal} transparent animationType="fade" onRequestClose={() => setShowDeleteModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.modalIconWrap}>
              <Feather name="alert-triangle" size={32} color="#EF4444" />
            </View>
            <ThemedText style={[styles.modalTitle, { color: theme.text }]}>Delete Goal</ThemedText>
            <ThemedText style={[styles.modalMessage, { color: theme.textSecondary }]}>
              Are you sure you want to delete this Goal?
            </ThemedText>
            <View style={styles.modalButtons}>
              <Pressable style={[styles.modalBtn, { backgroundColor: theme.backgroundSecondary }]} onPress={() => setShowDeleteModal(false)}>
                <ThemedText style={[styles.modalBtnText, { color: theme.text }]}>Cancel</ThemedText>
              </Pressable>
              <Pressable style={[styles.modalBtn, { backgroundColor: "#EF4444" }]} onPress={() => { setShowDeleteModal(false); if (goal.gid) onDelete?.(goal.gid); }}>
                <ThemedText style={[styles.modalBtnText, { color: "#FFFFFF" }]}>Delete</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function EmptyState({ onCreateGoal }: { onCreateGoal: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="target" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>No Goals Set Yet</ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        Create financial targets to track your progress toward your investment goals over the coming years.
      </ThemedText>
      <Pressable style={[styles.createButton, { backgroundColor: "#0A4D68" }]} onPress={onCreateGoal} testID="button-create-first-goal">
        <Feather name="plus" size={18} color="#FFFFFF" />
        <ThemedText style={styles.createButtonText}>Create New Goal</ThemedText>
      </Pressable>
    </View>
  );
}

function extractGoalsArray(data: any): GoalData[] {
  if (!data) return [];
  if (data.goals && Array.isArray(data.goals) && data.goals.length > 0) return data.goals;
  if (data.rawData) {
    const raw = data.rawData;
    if (raw.results && Array.isArray(raw.results)) return raw.results;
    if (raw.goals && Array.isArray(raw.goals)) return raw.goals;
    if (raw.goal && Array.isArray(raw.goal)) return raw.goal;
    if (raw.data && Array.isArray(raw.data)) return raw.data;
    const arrayKey = Object.keys(raw).find(
      (k) => k !== "code" && k !== "gtot" && Array.isArray(raw[k]) && raw[k].length > 0
    );
    if (arrayKey) return raw[arrayKey];
  }
  return [];
}

export default function TargetsScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, selectedMemberName, groupId } = useFamily();

  const buildQueryParams = () => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && selectedMemberId !== "0") {
      params.invid = String(selectedMemberId);
    }
    return params;
  };

  const { data: goalsData, isLoading, error } = useQuery({
    queryKey: ["/api/goals", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const params = buildQueryParams();
      const url = new URL("/api/goals", getApiUrl());
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch goals");
      return response.json();
    },
    enabled: !!user?.usr && selectedMemberId !== 0 && selectedMemberId !== "0",
    staleTime: 30 * 60 * 1000,
  });

  const goals = useMemo(() => extractGoalsArray(goalsData), [goalsData]);

  const goalGids = useMemo(() => {
    return goals.map(g => String(g.gid || "").trim()).filter(g => g && g !== "0");
  }, [goals]);

  const { data: mappedData } = useQuery({
    queryKey: ["/api/goals/mapped-investments", user?.usr, selectedMemberId, goalGids.join(",")],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || goalGids.length === 0) return null;
      const url = new URL("/api/goals/mapped-investments", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("gids", goalGids.join(","));
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr && goalGids.length > 0 && selectedMemberId !== 0 && selectedMemberId !== "0",
    staleTime: 30 * 60 * 1000,
  });

  const mappedByGoal: Record<string, { sipTotal: number; corpusTotal: number; holdings: number; reqCorpus?: number }> = mappedData?.mappedByGoal || {};

  const displayName = useMemo(() => {
    if (!selectedMemberName) return user?.invname || "Client";
    const name = selectedMemberName
      .replace(/\s*\(GH\)\s*$/, "")
      .replace(/\s*\(Member\)\s*$/, "")
      .replace(/\s*\(Consolidated\)\s*$/, "")
      .trim();
    return name || user?.invname || "Client";
  }, [selectedMemberName, user?.invname]);

  const navigation = useNavigation<any>();

  useEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: 250 }}>
          <Feather name="target" size={18} color="#0A4D68" />
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: "600", color: "#000", flexShrink: 1 }}>
            Targets - {displayName}
          </Text>
        </View>
      ),
    });
  }, [navigation, displayName]);

  const queryClient = useQueryClient();
  const [deleteMessage, setDeleteMessage] = useState<{ text: string; totalGoals: number } | null>(null);

  const handleCreateGoal = () => { navigation.navigate("CreateGoal"); };
  const handleEditGoal = useCallback((gid: string) => { navigation.navigate("EditGoal", { gid }); }, [navigation]);

  const deleteGoalMutation = useMutation({
    mutationFn: async (gid: string) => {
      const body: Record<string, any> = { usr: user?.usr, pwd: user?.pwd, gid };
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && selectedMemberId !== "0") {
        body.invid = String(selectedMemberId);
      }
      const response = await apiRequest("POST", "/api/goals/delete", body);
      return response.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
        setDeleteMessage({ text: data.message || "Deleted Successfully", totalGoals: data.totalGoals || 0 });
        setTimeout(() => setDeleteMessage(null), 4000);
      }
    },
  });

  const handleDeleteGoal = useCallback((gid: string) => { deleteGoalMutation.mutate(gid); }, [deleteGoalMutation]);

  const [mapPickerState, setMapPickerState] = useState<{ gid: string; goalName: string; type: "sip" | "lumpsum" } | null>(null);
  const [mapSearchText, setMapSearchText] = useState("");
  const [mapSelectedKeys, setMapSelectedKeys] = useState<Set<string>>(new Set());
  const [mapSubmitting, setMapSubmitting] = useState(false);
  const [mapStatus, setMapStatus] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const { data: portfolioForMap, isLoading: portfolioMapLoading } = useQuery<any>({
    queryKey: ["/api/portfolio", user?.usr, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/portfolio", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr && !!mapPickerState,
    staleTime: 30 * 60 * 1000,
  });

  const { data: sipDataForMap } = useQuery<any>({
    queryKey: ["/api/sip", user?.usr, selectedMemberId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/sip", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && String(selectedMemberId) !== "0") {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) return null;
      return response.json();
    },
    enabled: !!user?.usr && !!mapPickerState && mapPickerState.type === "sip",
    staleTime: 30 * 60 * 1000,
  });

  const sipInstallmentByFolio = useMemo(() => {
    const map: Record<string, number> = {};
    const sipItems = sipDataForMap?.sipData || [];
    sipItems.forEach((sip: any) => {
      const folio = String(sip.folio || "").trim();
      const actualFolio = String(sip.actualfolio || "").trim();
      const installment = typeof sip.installment === "string" ? parseFloat(sip.installment.replace(/,/g, "")) : (sip.installment || 0);
      if (installment > 0) {
        if (folio) map[folio] = (map[folio] || 0) + installment;
        if (actualFolio && actualFolio !== folio) map[actualFolio] = (map[actualFolio] || 0) + installment;
      }
    });
    return map;
  }, [sipDataForMap]);

  const isTruthyVal = (val: any): boolean => {
    return val === true || val === "true" || val === "1" || val === 1 || val === "Y" || val === "Yes";
  };

  const mappedKeysForGoal = useMemo(() => {
    if (!mapPickerState?.gid) return new Set<string>();
    const keys = new Set<string>();
    const mapped = mappedData?.goalInvestmentFolios?.[mapPickerState.gid];
    if (Array.isArray(mapped)) {
      mapped.forEach((f: any) => {
        const folio = String(f.folio || "").trim();
        const schemeId = String(f.scheme_id || "").trim();
        if (folio && schemeId) keys.add(`${folio}__${schemeId}`);
      });
    }
    return keys;
  }, [mapPickerState?.gid, mappedData]);

  const filteredMapHoldings = useMemo(() => {
    if (!portfolioForMap?.holdings || !mapPickerState) return [];
    return portfolioForMap.holdings.filter((h: any) => {
      const isSip = isTruthyVal(h.sip);
      if (mapPickerState.type === "sip" && !isSip) return false;
      if (mapPickerState.type === "lumpsum" && isSip) return false;
      const actualFolio = h.actualfolio || h.folio;
      const key = `${actualFolio}__${h.schemeid}`;
      if (mappedKeysForGoal.has(key)) return false;
      if (!mapSearchText.trim()) return true;
      const q = mapSearchText.toLowerCase();
      return (
        (h.schemename || "").toLowerCase().includes(q) ||
        (h.folio || "").toLowerCase().includes(q) ||
        (h.actualfolio || "").toLowerCase().includes(q)
      );
    });
  }, [portfolioForMap?.holdings, mapPickerState, mappedKeysForGoal, mapSearchText]);

  const toggleMapHolding = useCallback((key: string) => {
    setMapSelectedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const handleSubmitMap = useCallback(async () => {
    if (mapSelectedKeys.size === 0 || !mapPickerState || !user?.usr || !user?.pwd) return;
    setMapSubmitting(true);
    let successCount = 0;
    let failCount = 0;
    let lastError = "";
    for (const key of mapSelectedKeys) {
      const [folio, schemeId] = key.split("__");
      try {
        const baseUrl = getApiUrl();
        const url = new URL("/api/goals/map-scheme", baseUrl);
        const res = await fetch(url.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            usr: user.usr, pwd: user.pwd, gid: mapPickerState.gid, folio, scheme_id: schemeId,
            invid: selectedMemberId && String(selectedMemberId) !== "0" ? String(selectedMemberId) : undefined,
          }),
        });
        const result = await res.json();
        console.log("Map scheme response:", JSON.stringify(result));
        if (result.success) {
          successCount++;
        } else {
          failCount++;
          lastError = result.message || "Unknown error";
        }
      } catch (err: any) {
        console.error("Map scheme network error:", err);
        failCount++;
        lastError = err?.message || "Network error";
      }
    }
    setMapSelectedKeys(new Set());
    setMapPickerState(null);
    setMapSearchText("");
    setMapSubmitting(false);
    queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-investments"] });
    queryClient.invalidateQueries({ queryKey: ["/api/goals/mapped-schemes"] });
    if (failCount === 0) {
      setMapStatus({ type: "success", message: `${successCount} scheme${successCount > 1 ? "s" : ""} mapped successfully` });
    } else {
      setMapStatus({ type: "error", message: lastError || `${successCount} mapped, ${failCount} failed` });
    }
    setTimeout(() => setMapStatus(null), 8000);
  }, [mapSelectedKeys, mapPickerState, user, selectedMemberId, queryClient]);

  const handleAddSIP = useCallback((gid: string, goalName: string) => {
    setMapPickerState({ gid, goalName, type: "sip" });
    setMapSelectedKeys(new Set());
    setMapSearchText("");
  }, []);

  const handleAddLumpsum = useCallback((gid: string, goalName: string) => {
    setMapPickerState({ gid, goalName, type: "lumpsum" });
    setMapSelectedKeys(new Set());
    setMapSearchText("");
  }, []);

  const handleViewMappedSchemes = useCallback((gid: string, goalName: string) => {
    navigation.navigate("GoalMappedSchemes", { gid, goalName });
  }, [navigation]);

  const totalTargetRaw = useMemo(() => {
    return goals.reduce((sum, g) => {
      const val = g.future_value_cost || g.net_future_value || g.goalamt || g.goal_amount || g.goal_cost || g.amount || g.target_amount || 0;
      const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : val;
      return sum + (isNaN(num) ? 0 : num);
    }, 0);
  }, [goals]);

  const isConsolidated = selectedMemberId === 0 || selectedMemberId === "0";

  if (isConsolidated) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Feather name="users" size={48} color={theme.textSecondary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary, marginTop: 16, fontSize: 16, fontWeight: "600" }]}>
            Financial Targets are not available for Consolidated Group view
          </ThemedText>
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary, fontSize: 13, marginTop: 8 }]}>
            Please select an individual family member to view their goals
          </ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (isLoading) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#0A4D68" />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>Loading your financial targets...</ThemedText>
        </View>
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={styles.container}>
        <View style={styles.loadingContainer}>
          <View style={[styles.errorBox, { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" }]}>
            <Feather name="alert-circle" size={20} color="#EF4444" />
            <ThemedText style={[styles.errorText, { color: "#DC2626" }]}>Unable to load financial targets. Please try again later.</ThemedText>
          </View>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.xl + 80 }]} showsVerticalScrollIndicator={false}>
        {goals.length > 0 ? (
          <>
            <View style={styles.summaryRow}>
              <Pressable
                style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
                onPress={handleCreateGoal}
                testID="button-create-goal-summary"
              >
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Total Goals</ThemedText>
                <View style={styles.summaryValueRow}>
                  <ThemedText style={[styles.summaryValue, { color: "#0A4D68" }]}>{goals.length}</ThemedText>
                  <View style={styles.addGoalBtn}>
                    <Feather name="plus" size={16} color="#fff" />
                  </View>
                </View>
              </Pressable>
              <View style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Total Target</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: "#00C896" }]}>{formatLakhsCr(totalTargetRaw)}</ThemedText>
              </View>
            </View>

            <BarChart goals={goals} />

            {deleteMessage ? (
              <View style={[styles.deleteSuccessBanner, { backgroundColor: "#F0FDF4", borderColor: "#86EFAC" }]}>
                <Feather name="check-circle" size={18} color="#16A34A" />
                <View>
                  <ThemedText style={{ color: "#065F46", fontWeight: "600", fontSize: 14 }}>{deleteMessage.text}</ThemedText>
                  <ThemedText style={{ color: "#047857", fontSize: 12 }}>Total Goals: {deleteMessage.totalGoals}</ThemedText>
                </View>
              </View>
            ) : null}

            <View style={styles.timelineContainer}>
              <View style={[styles.timelineLine, { backgroundColor: "#D1D5DB" }]} />
              {[...goals].sort((a, b) => parseGoalYear(b) - parseGoalYear(a)).map((goal, index) => (
                <TimelineGoalCard
                  key={parseGoalId(goal) || index}
                  goal={goal}
                  index={index}
                  usr={user?.usr}
                  pwd={user?.pwd}
                  invid={selectedMemberId !== null && selectedMemberId !== 0 ? String(selectedMemberId) : undefined}
                  onDelete={handleDeleteGoal}
                  onEdit={handleEditGoal}
                  onAddSIP={handleAddSIP}
                  onAddLumpsum={handleAddLumpsum}
                  mappedInvestment={goal.gid ? mappedByGoal[goal.gid] : undefined}
                  onViewMappedSchemes={handleViewMappedSchemes}
                />
              ))}
            </View>

            <Pressable style={[styles.createButtonOutline, { borderColor: "#0A4D68" }]} onPress={handleCreateGoal} testID="button-create-new-goal">
              <Feather name="plus" size={18} color="#0A4D68" />
              <ThemedText style={[styles.createButtonOutlineText, { color: "#0A4D68" }]}>Create New Goal</ThemedText>
            </Pressable>
          </>
        ) : (
          <EmptyState onCreateGoal={handleCreateGoal} />
        )}
      </ScrollView>

      {mapStatus ? (
        <View style={[styles.mapStatusBanner, { backgroundColor: mapStatus.type === "success" ? "#E8FFF5" : "#FEF2F2", borderColor: mapStatus.type === "success" ? "#00C896" : "#EF4444" }]}>
          <Feather name={mapStatus.type === "success" ? "check-circle" : "alert-circle"} size={16} color={mapStatus.type === "success" ? "#00C896" : "#EF4444"} />
          <ThemedText style={{ color: mapStatus.type === "success" ? "#065F46" : "#991B1B", fontSize: 13, fontWeight: "500", flex: 1 }}>{mapStatus.message}</ThemedText>
        </View>
      ) : null}

      <Modal
        visible={!!mapPickerState}
        animationType="slide"
        transparent
        onRequestClose={() => { setMapPickerState(null); setMapSearchText(""); setMapSelectedKeys(new Set()); }}
      >
        <View style={styles.mapModalOverlay}>
          <View style={[styles.mapModalContainer, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.mapModalHeader}>
              <View style={{ flex: 1 }}>
                <ThemedText style={[styles.mapModalTitle, { color: theme.text }]}>
                  {mapPickerState?.type === "sip" ? "Map SIP Folios" : "Map Lumpsum Folios"}
                </ThemedText>
                <ThemedText style={{ fontSize: 12, color: theme.textSecondary }}>{mapPickerState?.goalName}</ThemedText>
              </View>
              <Pressable onPress={() => { setMapPickerState(null); setMapSearchText(""); setMapSelectedKeys(new Set()); }}>
                <Feather name="x" size={22} color={theme.textSecondary} />
              </Pressable>
            </View>

            <View style={[styles.mapSearchBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <Feather name="search" size={16} color={theme.textSecondary} />
              <TextInput
                style={[styles.mapSearchInput, { color: theme.text }]}
                placeholder="Search by scheme or folio..."
                placeholderTextColor={theme.textSecondary}
                value={mapSearchText}
                onChangeText={setMapSearchText}
              />
              {mapSearchText.length > 0 ? (
                <Pressable onPress={() => setMapSearchText("")}>
                  <Feather name="x-circle" size={16} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            {portfolioMapLoading ? (
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
                <ActivityIndicator size="large" color="#0A4D68" />
                <ThemedText style={{ color: theme.textSecondary, marginTop: 8, fontSize: 13 }}>Loading holdings...</ThemedText>
              </View>
            ) : filteredMapHoldings.length === 0 ? (
              <View style={{ flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 20 }}>
                <Feather name="inbox" size={40} color={theme.textSecondary} />
                <ThemedText style={{ color: theme.textSecondary, marginTop: 12, fontSize: 14, textAlign: "center" }}>
                  {mapPickerState?.type === "sip" ? "No SIP folios available to map" : "No lumpsum folios available to map"}
                </ThemedText>
              </View>
            ) : (
              <FlatList
                data={filteredMapHoldings}
                keyExtractor={(item: any) => `${item.actualfolio || item.folio}__${item.schemeid}`}
                contentContainerStyle={{ paddingBottom: 16 }}
                renderItem={({ item }: { item: any }) => {
                  const actualFolio = item.actualfolio || item.folio;
                  const key = `${actualFolio}__${item.schemeid}`;
                  const isSelected = mapSelectedKeys.has(key);
                  const val = typeof item.cval === "string" ? parseFloat(item.cval.replace(/,/g, "")) : (item.cval || 0);
                  const schemeType = item.schemetype || item.assettype || "";
                  const sipAmt = sipInstallmentByFolio[actualFolio] || 0;
                  return (
                    <Pressable
                      onPress={() => toggleMapHolding(key)}
                      style={[
                        styles.mapHoldingItem,
                        { backgroundColor: theme.cardBackground, borderColor: isSelected ? "#00C896" : theme.border },
                        isSelected ? { borderWidth: 2 } : null,
                      ]}
                    >
                      <View style={[styles.mapCheckbox, isSelected ? styles.mapCheckboxChecked : { borderColor: theme.border }]}>
                        {isSelected ? <Feather name="check" size={14} color="#fff" /> : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        <ThemedText style={{ fontSize: 13, fontWeight: "600", color: theme.text }} numberOfLines={2}>{item.schemename}</ThemedText>
                        {schemeType ? (
                          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
                            <View style={{ backgroundColor: "#0A4D6815", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                              <ThemedText style={{ fontSize: 10, color: "#0A4D68", fontWeight: "600" }}>{schemeType}</ThemedText>
                            </View>
                          </View>
                        ) : null}
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                          <ThemedText style={{ fontSize: 11, color: theme.textSecondary }}>Folio: {actualFolio}</ThemedText>
                          <ThemedText style={{ fontSize: 12, color: "#0A4D68", fontWeight: "600" }}>{formatRupeesCompact(isNaN(val) ? 0 : val)}</ThemedText>
                        </View>
                        {sipAmt > 0 ? (
                          <View style={{ flexDirection: "row", alignItems: "center", marginTop: 3 }}>
                            <Feather name="repeat" size={10} color="#00C896" />
                            <ThemedText style={{ fontSize: 11, color: "#00C896", fontWeight: "600", marginLeft: 4 }}>SIP: {formatRupeesCompact(sipAmt)}/month</ThemedText>
                          </View>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                }}
              />
            )}

            <View style={styles.mapModalFooter}>
              <Pressable style={[styles.mapCancelBtn, { borderColor: theme.border }]} onPress={() => { setMapPickerState(null); setMapSearchText(""); setMapSelectedKeys(new Set()); }}>
                <ThemedText style={{ color: theme.textSecondary, fontWeight: "600" }}>Cancel</ThemedText>
              </Pressable>
              <Pressable
                style={[styles.mapSubmitBtn, { opacity: mapSelectedKeys.size === 0 || mapSubmitting ? 0.5 : 1 }]}
                onPress={handleSubmitMap}
                disabled={mapSelectedKeys.size === 0 || mapSubmitting}
              >
                {mapSubmitting ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <ThemedText style={{ color: "#fff", fontWeight: "600" }}>Map {mapSelectedKeys.size > 0 ? `(${mapSelectedKeys.size})` : ""}</ThemedText>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  summaryValueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  addGoalBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#00C896",
    alignItems: "center",
    justifyContent: "center",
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

  tlCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  tlCardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  tlYearLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  tlActionIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  tlIconBtn: {
    padding: 5,
    borderRadius: 6,
  },
  tlGoalTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 12,
    lineHeight: 22,
  },
  tlIconInfoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
  },
  tlIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  tlInfoBlock: {
    flex: 1,
    paddingTop: 2,
  },
  tlInfoLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  tlInfoLabel: {
    fontSize: 13,
    fontWeight: "500",
  },
  tlInfoValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  tlAchievedPct: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
    marginBottom: 6,
  },
  tlProgressBg: {
    height: 5,
    borderRadius: 3,
  },
  tlProgressFill: {
    height: 5,
    borderRadius: 3,
  },
  tlTenureRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 12,
    gap: 4,
  },
  tlTenureLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  tlTenureLabel: {
    fontSize: 11,
    fontWeight: "500",
  },
  tlTenurePct: {
    fontSize: 12,
    fontWeight: "700",
  },

  collapsibleSection: {
    borderTopWidth: 1,
    marginTop: 10,
  },
  collapsibleHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    gap: 8,
  },
  collapsibleIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  collapsibleTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  collapsibleBody: {
    paddingBottom: 8,
  },

  mappingGrid: {},
  mappingRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  mappingCell: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 4,
    alignItems: "center",
  },
  mappingLabel: {
    fontSize: 10,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: 3,
  },
  mappingValue: {
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  mappingDivider: {
    width: 1,
    alignSelf: "stretch",
  },
  mappingRowDivider: {
    height: 1,
    marginHorizontal: 4,
    marginVertical: 4,
  },
  mappingAddBtn: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  mappedValueRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  deficitBadge: {
    marginTop: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "#FEF2F2",
  },
  deficitText: {
    fontSize: 9,
    fontWeight: "600",
    color: "#EF4444",
    textAlign: "center",
  },

  investPlanRow: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    marginBottom: 10,
    overflow: "hidden",
  },
  investPlanCell: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  investPlanLabel: {
    fontSize: 10,
    textAlign: "center",
    marginBottom: 3,
  },
  investPlanValue: {
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  investPlanDivider: {
    width: 1,
  },
  investPlanOrContainer: {
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  investPlanOrText: {
    fontSize: 10,
    fontWeight: "600",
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
  deleteSuccessBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  modalContent: {
    width: "100%",
    maxWidth: 340,
    borderRadius: BorderRadius.md,
    padding: Spacing.xl,
    alignItems: "center",
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FEF2F2",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  modalMessage: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: Spacing.xl,
    lineHeight: 20,
  },
  modalButtons: {
    flexDirection: "row",
    gap: Spacing.md,
    width: "100%",
  },
  modalBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  modalBtnText: {
    fontSize: 15,
    fontWeight: "600",
  },
  mapStatusBanner: {
    position: "absolute",
    bottom: 20,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  mapModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  mapModalContainer: {
    maxHeight: "80%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  mapModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 12,
  },
  mapModalTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  mapSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: 12,
  },
  mapSearchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 2,
  },
  mapHoldingItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginBottom: 8,
    padding: 12,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  mapCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  mapCheckboxChecked: {
    backgroundColor: "#00C896",
    borderColor: "#00C896",
  },
  mapModalFooter: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  mapCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
  },
  mapSubmitBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#0A4D68",
    alignItems: "center",
  },
});

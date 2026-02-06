import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, RefreshControl, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Svg, { Circle } from "react-native-svg";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

type Criterion = {
  id: string;
  name: string;
  description: string;
  score: number;
  maxScore: number;
  status: "pass" | "partial" | "fail";
  details: string;
  applicable: boolean;
};

type PortfolioStats = {
  totalValue: number;
  totalSchemes: number;
  wtAvgDays: number;
  xirr: number;
  hybridPercent: number;
  maxSchemePercent: number;
  maxSchemeName: string;
  hasSmallCap: boolean;
  hasCreditRisk: boolean;
  hasSectoral: boolean;
};

type XRayData = {
  totalScore: number;
  maxScore: number;
  investorAge: number;
  investorName: string;
  criteria: Criterion[];
  portfolioStats: PortfolioStats;
};

type XRayResponse = {
  success: boolean;
  data?: XRayData;
  message?: string;
};

function getScoreColor(score: number): string {
  if (score < 20) return "#E53E3E";
  if (score < 30) return "#E5A525";
  if (score < 40) return "#48BB78";
  return "#00C896";
}

function getScoreLabel(score: number): { label: string; subtitle: string } {
  if (score < 20) return { label: "Poor", subtitle: "Needs Immediate Attention" };
  if (score < 30) return { label: "Average", subtitle: "Talk to your RM" };
  if (score < 40) return { label: "Good", subtitle: "On the right track" };
  return { label: "Excellent", subtitle: "Well managed portfolio" };
}

function getStatusColor(status: string): string {
  if (status === "pass") return "#00C896";
  if (status === "partial") return "#E5A525";
  return "#E53E3E";
}

function getStatusIcon(status: string): "check-circle" | "alert-circle" | "x-circle" {
  if (status === "pass") return "check-circle";
  if (status === "partial") return "alert-circle";
  return "x-circle";
}

function formatCurrency(value: number): string {
  const prefix = value < 0 ? "-" : "";
  const absValue = Math.abs(value);
  if (absValue >= 10000000) return `${prefix}\u20B9${(absValue / 10000000).toFixed(2)} Cr`;
  if (absValue >= 100000) return `${prefix}\u20B9${(absValue / 100000).toFixed(2)} L`;
  if (absValue >= 1000) return `${prefix}\u20B9${(absValue / 1000).toFixed(2)} K`;
  return `${prefix}\u20B9${absValue.toFixed(0)}`;
}

function ScoreRing({ score, maxScore, size = 180 }: { score: number; maxScore: number; size?: number }) {
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = maxScore > 0 ? score / maxScore : 0;
  const strokeDashoffset = circumference * (1 - progress);
  const color = getScoreColor(score);

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${center}, ${center}`}
        />
      </Svg>
      <View style={{ position: "absolute", alignItems: "center" }}>
        <ThemedText style={{ fontSize: 36, fontWeight: "700", color }}>
          {score}
        </ThemedText>
        <ThemedText style={{ fontSize: 14, fontWeight: "500", color: "#718096" }}>
          out of {maxScore}
        </ThemedText>
      </View>
    </View>
  );
}

function CriterionCard({ criterion, theme }: { criterion: Criterion; theme: any }) {
  const statusColor = getStatusColor(criterion.status);
  const statusIcon = getStatusIcon(criterion.status);

  return (
    <View style={[styles.criterionCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.criterionHeader}>
        <View style={styles.criterionTitleRow}>
          <Feather name={statusIcon} size={20} color={statusColor} />
          <ThemedText style={[styles.criterionName, { color: theme.text }]}>
            {criterion.name}
          </ThemedText>
        </View>
        <View style={[styles.scoreBadge, { backgroundColor: statusColor + "1A" }]}>
          <ThemedText style={[styles.scoreBadgeText, { color: statusColor }]}>
            {criterion.score}/{criterion.maxScore}
          </ThemedText>
        </View>
      </View>
      <ThemedText style={[styles.criterionDescription, { color: theme.textSecondary }]}>
        {criterion.description}
      </ThemedText>
      <View style={[styles.detailsContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <ThemedText style={[styles.detailsText, { color: theme.text }]}>
          {criterion.details}
        </ThemedText>
      </View>
      {!criterion.applicable ? (
        <View style={styles.notApplicableRow}>
          <Feather name="info" size={12} color={theme.textTertiary} />
          <ThemedText style={[styles.notApplicableText, { color: theme.textTertiary }]}>
            Not applicable for this profile
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

function StatCard({ label, value, icon, theme }: { label: string; value: string; icon: any; theme: any }) {
  return (
    <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <Feather name={icon} size={18} color="#0A4D68" />
      <ThemedText style={[styles.statValue, { color: theme.text }]}>{value}</ThemedText>
      <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>{label}</ThemedText>
    </View>
  );
}

function generatePdfHtml(data: XRayData): string {
  const scoreColor = getScoreColor(data.totalScore);
  const { label: scoreLabel, subtitle: scoreSubtitle } = getScoreLabel(data.totalScore);
  const today = new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });

  const criteriaRows = data.criteria
    .map((c) => {
      const statusColor = getStatusColor(c.status);
      const statusLabel = c.status === "pass" ? "Pass" : c.status === "partial" ? "Partial" : "Fail";
      return `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #E2E8F0; font-weight: 600;">${c.name}</td>
          <td style="padding: 10px; border-bottom: 1px solid #E2E8F0; text-align: center;">
            <span style="background: ${statusColor}1A; color: ${statusColor}; padding: 4px 10px; border-radius: 12px; font-weight: 600;">${c.score}/${c.maxScore}</span>
          </td>
          <td style="padding: 10px; border-bottom: 1px solid #E2E8F0; color: ${statusColor}; font-weight: 500;">${statusLabel}</td>
          <td style="padding: 10px; border-bottom: 1px solid #E2E8F0; color: #4A5568; font-size: 13px;">${c.details}</td>
        </tr>`;
    })
    .join("");

  const formatVal = (v: number) => {
    const abs = Math.abs(v);
    if (abs >= 10000000) return `\u20B9${(abs / 10000000).toFixed(2)} Cr`;
    if (abs >= 100000) return `\u20B9${(abs / 100000).toFixed(2)} L`;
    if (abs >= 1000) return `\u20B9${(abs / 1000).toFixed(2)} K`;
    return `\u20B9${abs.toFixed(0)}`;
  };

  return `
    <html>
    <head>
      <meta charset="utf-8" />
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 24px; color: #1A202C; }
        .header { text-align: center; margin-bottom: 24px; border-bottom: 2px solid #0A4D68; padding-bottom: 16px; }
        .header h1 { color: #0A4D68; margin: 0 0 4px; font-size: 22px; }
        .header p { color: #718096; margin: 0; font-size: 13px; }
        .score-section { text-align: center; margin: 24px 0; }
        .score-circle { display: inline-block; width: 100px; height: 100px; border-radius: 50%; border: 8px solid ${scoreColor}; line-height: 84px; font-size: 28px; font-weight: 700; color: ${scoreColor}; }
        .investor-info { text-align: center; margin: 12px 0 24px; color: #4A5568; }
        table { width: 100%; border-collapse: collapse; margin: 16px 0; }
        th { background: #0A4D68; color: white; padding: 10px; text-align: left; font-size: 13px; }
        th:nth-child(2), th:nth-child(3) { text-align: center; }
        .stats-grid { display: flex; gap: 16px; margin: 16px 0; }
        .stat-box { flex: 1; background: #F7FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px; text-align: center; }
        .stat-box .value { font-size: 18px; font-weight: 700; color: #0A4D68; }
        .stat-box .label { font-size: 12px; color: #718096; margin-top: 4px; }
        .disclaimer { margin-top: 32px; padding: 12px; background: #FFF5F5; border-left: 3px solid #E53E3E; font-size: 11px; color: #718096; }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>Portfolio X-Ray Report</h1>
        <p>Durga Financial Services | ${today}</p>
      </div>
      <div class="score-section">
        <div class="score-circle">${data.totalScore}/${data.maxScore}</div>
        <div style="font-size: 20px; font-weight: 700; color: ${scoreColor}; margin-top: 8px;">${scoreLabel}</div>
        <div style="font-size: 13px; color: #718096;">${scoreSubtitle}</div>
      </div>
      <div class="investor-info">
        <strong>${data.investorName}</strong>${data.investorAge > 0 ? ` | Age: ${data.investorAge} years` : ""}
      </div>
      <h3 style="color: #0A4D68; margin: 20px 0 8px;">Score Breakdown</h3>
      <table>
        <tr><th>Criterion</th><th>Score</th><th>Status</th><th>Details</th></tr>
        ${criteriaRows}
      </table>
      <h3 style="color: #0A4D68; margin: 20px 0 8px;">Portfolio Summary</h3>
      <div class="stats-grid">
        <div class="stat-box"><div class="value">${formatVal(data.portfolioStats.totalValue)}</div><div class="label">Total Value</div></div>
        <div class="stat-box"><div class="value">${data.portfolioStats.totalSchemes}</div><div class="label">Schemes</div></div>
        <div class="stat-box"><div class="value">${data.portfolioStats.wtAvgDays}</div><div class="label">Avg Days</div></div>
        <div class="stat-box"><div class="value">${data.portfolioStats.xirr.toFixed(2)}%</div><div class="label">XIRR</div></div>
      </div>
      <div class="disclaimer">
        <strong>Disclaimer:</strong> This report is for informational purposes only and does not constitute investment advice.
        Past performance is not indicative of future results. The scoring is based on general guidelines and may not apply to all investors.
        Please consult with your financial advisor before making investment decisions.
      </div>
    </body>
    </html>`;
}

const RISK_QUESTIONS = [
  {
    key: "qualification",
    question: "Qualification",
    options: [
      { label: "Undergraduate", value: 3 },
      { label: "Graduate", value: 6 },
      { label: "Post Graduate", value: 9 },
      { label: "Professional", value: 7 },
      { label: "Others", value: 5 },
    ],
  },
  {
    key: "occupation",
    question: "Occupation",
    options: [
      { label: "Housewife / Unemployed", value: 4 },
      { label: "Pvt. Ltd. Co. employee / Retired", value: 6 },
      { label: "Public Ltd. Co. employee / Govt. employee", value: 7 },
      { label: "Business / Self-employed / Professional", value: 8 },
      { label: "Student", value: 9 },
    ],
  },
  {
    key: "emp_level",
    question: "Employment Level",
    options: [
      { label: "None / Others (no fixed income source)", value: 4 },
      { label: "Junior Level (executives, trainees etc)", value: 6 },
      { label: "Middle Level (Managers, Asst. Managers etc)", value: 8 },
      { label: "Senior Level (Directors, CEO, Proprietor, Partner, Doctors, CAs, etc)", value: 10 },
    ],
  },
  {
    key: "earning_members",
    question: "Total Earning Members in Family",
    options: [
      { label: "1", value: 5 },
      { label: "More than 1", value: 9 },
    ],
  },
  {
    key: "dependent_members",
    question: "Total Dependent Members in Family",
    options: [
      { label: "0", value: 10 },
      { label: "1-2", value: 5 },
      { label: "3-4", value: 3 },
      { label: "More than 4", value: 2 },
    ],
  },
  {
    key: "have_home",
    question: "Do you have your own home?",
    options: [
      { label: "Yes", value: 7 },
      { label: "No", value: 4 },
    ],
  },
  {
    key: "saving_perc",
    question: "How much do you save out of your annual earnings?",
    options: [
      { label: "Less than 10%", value: 2 },
      { label: "10% to 25%", value: 4 },
      { label: "25% to 50%", value: 6 },
      { label: "More than 50%", value: 7 },
    ],
  },
  {
    key: "savings_acc",
    question: "How much savings/assets have you accumulated so far?",
    options: [
      { label: "No assets", value: 2 },
      { label: "Moderate asset level", value: 4 },
      { label: "Satisfactory asset level", value: 6 },
      { label: "High asset level", value: 9 },
    ],
  },
  {
    key: "investment_exp",
    question: "What do you expect your assets to deliver?",
    options: [
      { label: "Regular income flow", value: 3 },
      { label: "Appreciation / Growth", value: 9 },
    ],
  },
  {
    key: "investment_dec",
    question: "How do you make your investment decisions?",
    options: [
      { label: "Based on primary information only", value: 2 },
      { label: "Only after thoroughly checking the primary info thru other sources", value: 8 },
    ],
  },
  {
    key: "define_risk",
    question: "How do you define 'RISK' in a financial context?",
    options: [
      { label: "Opportunity to make more money", value: 8 },
      { label: "Uncertainty", value: 5 },
      { label: "Danger - Stay away", value: 2 },
    ],
  },
] as const;

type RiskAnswers = Record<string, number>;

export default function PortfolioXRayScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId, members } = useFamily();
  const [pdfLoading, setPdfLoading] = useState(false);
  const [riskModalVisible, setRiskModalVisible] = useState(false);
  const [riskAnswers, setRiskAnswers] = useState<RiskAnswers>({});
  const [riskSubmitting, setRiskSubmitting] = useState(false);
  const [riskError, setRiskError] = useState("");
  const queryClient = useQueryClient();

  const allQuestionsAnswered = RISK_QUESTIONS.every((q) => riskAnswers[q.key] !== undefined);

  const handleRiskSubmit = useCallback(async () => {
    if (!user || !allQuestionsAnswered) return;
    setRiskSubmitting(true);
    setRiskError("");
    try {
      const baseUrl = getApiUrl();
      const res = await fetch(new URL("/api/risk-profiling", baseUrl).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usr: user.usr,
          pwd: user.pwd,
          ...riskAnswers,
        }),
      });
      const result = await res.json();
      if (result.success) {
        queryClient.invalidateQueries({ queryKey: ["/api/risk-rating"] });
        setRiskModalVisible(false);
        setRiskAnswers({});
      } else {
        setRiskError(result.message || "Submission failed. Please try again.");
      }
    } catch (e: any) {
      setRiskError(e?.message || "Connection error. Please try again.");
    } finally {
      setRiskSubmitting(false);
    }
  }, [user, riskAnswers, allQuestionsAnswered, queryClient]);

  const queryUrl = useMemo(() => {
    if (!user) return null;
    const baseUrl = getApiUrl();
    const url = new URL("/api/portfolio-xray", baseUrl);
    url.searchParams.set("usr", user.usr);
    url.searchParams.set("pwd", user.pwd);

    let dob = user.invdob;
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) url.searchParams.set("group_id", String(groupId));
    } else if (selectedMemberId) {
      url.searchParams.set("invid", String(selectedMemberId));
      const member = members.find((m) => m.invid === selectedMemberId);
      if (member?.invdob) dob = member.invdob;
    }
    if (dob) url.searchParams.set("invdob", dob);
    return url.toString();
  }, [user, selectedMemberId, groupId, members]);

  const riskRatingUrl = useMemo(() => {
    if (!user) return null;
    const baseUrl = getApiUrl();
    const url = new URL("/api/risk-rating", baseUrl);
    url.searchParams.set("usr", user.usr);
    url.searchParams.set("pwd", user.pwd);
    return url.toString();
  }, [user]);

  const { data, isLoading, isError, error, refetch } = useQuery<XRayResponse>({
    queryKey: ["/api/portfolio-xray", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!queryUrl) throw new Error("No user");
      const res = await fetch(queryUrl);
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled: !!queryUrl,
    staleTime: 5 * 60 * 1000,
  });

  const { data: riskData } = useQuery<{ success: boolean; code: number; riskProfile: string }>({
    queryKey: ["/api/risk-rating", user?.usr],
    queryFn: async () => {
      if (!riskRatingUrl) throw new Error("No user");
      const res = await fetch(riskRatingUrl);
      if (!res.ok) throw new Error("Failed to fetch risk rating");
      return res.json();
    },
    enabled: !!riskRatingUrl,
    staleTime: 30 * 60 * 1000,
  });

  const handleDownloadPdf = useCallback(async () => {
    if (!data?.data) return;
    setPdfLoading(true);
    try {
      const html = generatePdfHtml(data.data);
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Portfolio X-Ray Report" });
      }
    } catch (e) {
      console.error("PDF generation error:", e);
    } finally {
      setPdfLoading(false);
    }
  }, [data]);

  const xrayData = data?.data;

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <ActivityIndicator size="large" color="#0A4D68" />
        <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
          Analyzing portfolio...
        </ThemedText>
      </View>
    );
  }

  if (isError || !data?.success || !xrayData) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
          <Feather name="alert-triangle" size={48} color={theme.textTertiary} />
        </View>
        <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
          Unable to Analyze
        </ThemedText>
        <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
          {data?.message || (error as Error)?.message || "Could not fetch portfolio data for analysis."}
        </ThemedText>
        <Pressable style={[styles.retryButton, { backgroundColor: "#0A4D68" }]} onPress={() => refetch()}>
          <Feather name="refresh-cw" size={16} color="#FFF" />
          <ThemedText style={styles.retryButtonText}>Retry</ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <>
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: headerHeight + Spacing.xl, paddingBottom: tabBarHeight + Spacing.xl },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => refetch()} tintColor="#0A4D68" />}
    >
      <View style={[styles.heroCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ScoreRing score={xrayData.totalScore} maxScore={xrayData.maxScore} />
        <ThemedText style={{ fontSize: 22, fontWeight: "700", color: getScoreColor(xrayData.totalScore), marginTop: Spacing.sm }}>
          {getScoreLabel(xrayData.totalScore).label}
        </ThemedText>
        <ThemedText style={{ fontSize: 13, fontWeight: "500", color: theme.textSecondary, marginTop: 2 }}>
          {getScoreLabel(xrayData.totalScore).subtitle}
        </ThemedText>
        {xrayData.investorName ? (
          <ThemedText style={[styles.investorName, { color: theme.text, marginTop: Spacing.md }]}>
            {xrayData.investorName}{xrayData.investorAge > 0 ? ` (${xrayData.investorAge})` : ""}
          </ThemedText>
        ) : null}
        <View style={styles.riskProfileRow}>
          {riskData?.code === 1 && riskData.riskProfile ? (
            <>
              <ThemedText style={{ fontSize: 14, fontWeight: "500", color: theme.textSecondary }}>
                Risk Profile:{" "}
              </ThemedText>
              <ThemedText style={{ fontSize: 14, fontWeight: "700", color: "#0A4D68" }}>
                {riskData.riskProfile}
              </ThemedText>
              <Pressable style={styles.editRiskIcon} onPress={() => { setRiskAnswers({}); setRiskError(""); setRiskModalVisible(true); }}>
                <Feather name="edit-2" size={14} color="#0A4D68" />
              </Pressable>
            </>
          ) : riskData?.code === 0 ? (
            <Pressable style={styles.createRiskButton} onPress={() => { setRiskAnswers({}); setRiskError(""); setRiskModalVisible(true); }}>
              <Feather name="alert-circle" size={14} color="#E5A525" />
              <ThemedText style={{ fontSize: 13, fontWeight: "600", color: "#E5A525", marginLeft: 6 }}>
                No Risk Profile - Create it now
              </ThemedText>
              <Feather name="chevron-right" size={14} color="#E5A525" style={{ marginLeft: 4 }} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
        Score Breakdown
      </ThemedText>
      {xrayData.criteria.map((c) => (
        <CriterionCard key={c.id} criterion={c} theme={theme} />
      ))}

      <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
        Portfolio Stats
      </ThemedText>
      <View style={styles.statsGrid}>
        <StatCard label="Total Value" value={formatCurrency(xrayData.portfolioStats.totalValue)} icon="briefcase" theme={theme} />
        <StatCard label="Schemes" value={String(xrayData.portfolioStats.totalSchemes)} icon="layers" theme={theme} />
      </View>
      <View style={styles.statsGrid}>
        <StatCard label="Avg Days" value={String(xrayData.portfolioStats.wtAvgDays)} icon="clock" theme={theme} />
        <StatCard label="XIRR" value={`${xrayData.portfolioStats.xirr.toFixed(2)}%`} icon="trending-up" theme={theme} />
      </View>

      <Pressable
        style={[styles.downloadButton, { opacity: pdfLoading ? 0.6 : 1 }]}
        onPress={handleDownloadPdf}
        disabled={pdfLoading}
        testID="button-download-report"
      >
        {pdfLoading ? (
          <ActivityIndicator size="small" color="#FFF" />
        ) : (
          <Feather name="download" size={18} color="#FFF" />
        )}
        <ThemedText style={styles.downloadButtonText}>
          {pdfLoading ? "Generating..." : "Download Report"}
        </ThemedText>
      </Pressable>
    </ScrollView>

    <Modal
      visible={riskModalVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setRiskModalVisible(false)}
    >
      <View style={rpStyles.overlay}>
        <View style={[rpStyles.container, { backgroundColor: theme.background }]}>
          <View style={rpStyles.header}>
            <ThemedText style={rpStyles.headerTitle}>Risk Profiling Questionnaire</ThemedText>
            <Pressable onPress={() => setRiskModalVisible(false)} style={rpStyles.closeButton}>
              <Feather name="x" size={22} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView style={rpStyles.scrollArea} contentContainerStyle={rpStyles.scrollContent} showsVerticalScrollIndicator={false}>
            {RISK_QUESTIONS.map((q, qIndex) => (
              <View key={q.key} style={rpStyles.questionBlock}>
                <ThemedText style={[rpStyles.questionNumber, { color: theme.textSecondary }]}>
                  {qIndex + 1} of {RISK_QUESTIONS.length}
                </ThemedText>
                <ThemedText style={[rpStyles.questionText, { color: theme.text }]}>
                  {q.question}
                </ThemedText>
                <View style={rpStyles.optionsContainer}>
                  {q.options.map((opt) => {
                    const isSelected = riskAnswers[q.key] === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        style={[
                          rpStyles.optionButton,
                          { borderColor: isSelected ? "#0A4D68" : theme.border },
                          isSelected ? { backgroundColor: "#0A4D6810" } : null,
                        ]}
                        onPress={() => setRiskAnswers((prev) => ({ ...prev, [q.key]: opt.value }))}
                      >
                        <View style={[rpStyles.radio, { borderColor: isSelected ? "#0A4D68" : theme.textSecondary }]}>
                          {isSelected ? <View style={rpStyles.radioFill} /> : null}
                        </View>
                        <ThemedText style={[rpStyles.optionLabel, { color: isSelected ? "#0A4D68" : theme.text }]}>
                          {opt.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}

            {riskError ? (
              <View style={rpStyles.errorBox}>
                <Feather name="alert-triangle" size={16} color="#E53E3E" />
                <ThemedText style={rpStyles.errorText}>{riskError}</ThemedText>
              </View>
            ) : null}

            <Pressable
              style={[rpStyles.submitButton, { opacity: allQuestionsAnswered && !riskSubmitting ? 1 : 0.5 }]}
              onPress={handleRiskSubmit}
              disabled={!allQuestionsAnswered || riskSubmitting}
            >
              {riskSubmitting ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Feather name="check-circle" size={18} color="#FFF" />
              )}
              <ThemedText style={rpStyles.submitButtonText}>
                {riskSubmitting ? "Submitting..." : "Submit Risk Profile"}
              </ThemedText>
            </Pressable>

            {!allQuestionsAnswered ? (
              <ThemedText style={[rpStyles.hintText, { color: theme.textSecondary }]}>
                Please answer all {RISK_QUESTIONS.length} questions to submit
              </ThemedText>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
  },
  loadingText: {
    ...Typography.body,
    marginTop: Spacing.lg,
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
    marginBottom: Spacing.xl,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  retryButtonText: {
    color: "#FFF",
    fontWeight: "600",
    fontSize: 15,
  },
  heroCard: {
    alignItems: "center",
    paddingVertical: Spacing["2xl"],
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.xl,
  },
  heroLabel: {
    ...Typography.caption,
    fontWeight: "600",
    marginTop: Spacing.md,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  investorName: {
    ...Typography.h3,
    marginTop: Spacing.sm,
  },
  investorAge: {
    ...Typography.caption,
    marginTop: 2,
  },
  riskProfileRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.sm,
    flexWrap: "wrap",
  },
  editRiskIcon: {
    marginLeft: 8,
    padding: 4,
  },
  createRiskButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#FFF8E7",
    borderWidth: 1,
    borderColor: "#E5A52540",
  },
  sectionTitle: {
    ...Typography.h4,
    marginBottom: Spacing.md,
    marginTop: Spacing.sm,
  },
  criterionCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  criterionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  criterionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flex: 1,
  },
  criterionName: {
    ...Typography.h4,
    flex: 1,
  },
  scoreBadge: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
  scoreBadgeText: {
    fontSize: 13,
    fontWeight: "700",
  },
  criterionDescription: {
    ...Typography.small,
    marginBottom: Spacing.sm,
  },
  detailsContainer: {
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
  },
  detailsText: {
    ...Typography.caption,
    fontWeight: "500",
  },
  notApplicableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: Spacing.sm,
  },
  notApplicableText: {
    fontSize: 11,
  },
  statsGrid: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  statCard: {
    flex: 1,
    alignItems: "center",
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.xs,
  },
  statValue: {
    ...Typography.h3,
  },
  statLabel: {
    ...Typography.small,
  },
  downloadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0A4D68",
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
    marginTop: Spacing.md,
    marginBottom: Spacing.xl,
  },
  downloadButtonText: {
    color: "#FFF",
    fontWeight: "700",
    fontSize: 16,
  },
});

const rpStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  container: {
    maxHeight: "92%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: Spacing.lg,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0A4D68",
  },
  closeButton: {
    padding: 4,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    paddingBottom: 40,
  },
  questionBlock: {
    marginBottom: Spacing.xl,
  },
  questionNumber: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  questionText: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  optionsContainer: {
    gap: Spacing.sm,
  },
  optionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
    gap: Spacing.md,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  radioFill: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#0A4D68",
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: "500",
    flex: 1,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
    marginBottom: Spacing.lg,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
    color: "#E53E3E",
    flex: 1,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0A4D68",
    paddingVertical: 16,
    borderRadius: BorderRadius.sm,
    gap: Spacing.sm,
  },
  submitButtonText: {
    color: "#FFF",
    fontWeight: "700",
    fontSize: 16,
  },
  hintText: {
    fontSize: 12,
    textAlign: "center",
    marginTop: Spacing.md,
  },
});

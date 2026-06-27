import { View, ScrollView, StyleSheet, RefreshControl, ActivityIndicator, Dimensions, Pressable, Modal, Text, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useCallback, useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import Svg, { Circle, G, Path, Line, Text as SvgText } from "react-native-svg";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography, Gradients } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useWealthChart } from "@/contexts/WealthChartContext";
import { getApiUrl } from "@/lib/query-client";
import { pushCrmAction } from "@/lib/crm-actions";
import { formatCurrency } from "@/lib/format-currency";

import authBgTexture from "../../assets/images/auth-bg-texture.png";

type Holding = {
  folio?: string;
  actualfolio?: string;
  assettype?: string;
  schemetype?: string;
  invname?: string;
  schemename?: string;
  schemeid?: string;
  amc_id?: string;
  amc_name?: string;
  pur?: string;
  sin?: string;
  days?: string;
  red?: string;
  sout?: string;
  divr?: string;
  divp?: string;
  cval?: string;
  abs?: string;
  xirr?: string;
  sip?: string;
  stp?: string;
  swp?: string;
};

type PortfolioSummary = {
  cost: number;
  value: number;
  unrealisedGainLoss: number;
  sipFoliosValue: number;
  nonSipFoliosValue: number;
  swpFoliosValue: number;
  totalPurchase: number;
  totalSwitchIn: number;
  totalRedemption: number;
  totalSwitchOut: number;
  totalDivr: number;
  totalDivp: number;
  netInvestment: number;
  investedNet: number;
  absoluteReturn: number;
  wtAvgDays: number;
  holdingsCount: number;
};

type AllocationViewType = 'asset' | 'subasset' | 'amc';

const ALLOCATION_OPTIONS: { value: AllocationViewType; label: string }[] = [
  { value: 'asset', label: 'Asset Allocation' },
  { value: 'subasset', label: 'Sub Asset Allocation' },
  { value: 'amc', label: 'AMC Allocation' },
];

type ChartPeriodType = 'ytd' | '1m' | '3m' | '6m' | '1y' | '2y' | '3y' | '4y' | '5y' | '10y' | 'all';

const CHART_PERIOD_OPTIONS: { value: ChartPeriodType; label: string }[] = [
  { value: 'ytd', label: 'YTD' },
  { value: '1m', label: '1 Month' },
  { value: '3m', label: '3 Months' },
  { value: '6m', label: '6 Months' },
  { value: '1y', label: '1 Year' },
  { value: '2y', label: '2 Years' },
  { value: '3y', label: '3 Years' },
  { value: '4y', label: '4 Years' },
  { value: '5y', label: '5 Years' },
  { value: '10y', label: '10 Years' },
  { value: 'all', label: 'All' },
];

type PortfolioResponse = {
  success: boolean;
  holdings?: Holding[];
  summary?: PortfolioSummary;
  cagr?: string;
  xirr?: string;
  message?: string;
};

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatPercent(value: number): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function formatUpdatedAt(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  const time = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  if (isToday) {
    return `today, ${time}`;
  }
  const day = date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  return `${day}, ${time}`;
}

const CHART_COLORS = ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B'];

type AssetAllocation = { name: string; value: number; percentage: number; color: string };

function DonutChart({ data, size = 160 }: { data: AssetAllocation[]; size?: number }) {
  const { theme } = useTheme();
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercentage = 0;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={theme.border}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {data.map((segment, index) => {
          const percentage = segment.percentage / 100;
          const strokeDasharray = `${circumference * percentage} ${circumference}`;
          const rotation = cumulativePercentage * 360 - 90;
          cumulativePercentage += percentage;

          return (
            <Circle
              key={index}
              cx={center}
              cy={center}
              r={radius}
              stroke={segment.color}
              strokeWidth={strokeWidth}
              strokeDasharray={strokeDasharray}
              strokeLinecap="butt"
              fill="none"
              rotation={rotation}
              origin={`${center}, ${center}`}
            />
          );
        })}
      </Svg>
    </View>
  );
}

type WealthChartProps = {
  theme: any;
  chartData: Array<{
    date: string;
    dateTimestamp: number;
    cumulativeInvested: number;
    amountAdded?: number;
    amountWithdrawn?: number;
    netChange?: number;
  }>;
  isLoading: boolean;
  startDate: Date;
  endDate: Date;
  folioProgress?: {
    total: number;
    completed: number;
    current: string;
    completedList: string[];
  };
};

function PerformanceLineChart({ theme, chartData, isLoading, startDate, endDate, folioProgress }: WealthChartProps) {
  const width = Dimensions.get('window').width - Spacing.lg * 4 - 8;
  const height = 140;
  const padding = { left: 36, right: 16, top: 10, bottom: 24 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;

  if (isLoading) {
    const progressPercent = folioProgress && folioProgress.total > 0 
      ? Math.round((folioProgress.completed / folioProgress.total) * 100) 
      : 0;
    const progressWidth = folioProgress && folioProgress.total > 0
      ? (folioProgress.completed / folioProgress.total) * (width - 40)
      : 0;
    
    return (
      <View style={{ width, height, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="small" color={theme.primary} />
        <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 8 }}>
          Loading chart data...
        </Text>
      </View>
    );
  }

  // Filter data by date range
  const filteredData = chartData.filter(d => {
    const txnDate = d.dateTimestamp;
    return txnDate >= startDate.getTime() && txnDate <= endDate.getTime();
  });

  if (filteredData.length === 0) {
    return (
      <View style={{ width, height, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
          No transactions in selected period
        </Text>
      </View>
    );
  }

  // Group data by month for cleaner bar chart
  const monthlyData: Map<string, { added: number; withdrawn: number; cumulative: number; label: string }> = new Map();
  
  filteredData.forEach(d => {
    const dateParts = d.date.split('-');
    if (dateParts.length >= 3) {
      const monthKey = `${dateParts[1]}-${dateParts[2]}`; // e.g. "Apr-2024"
      const existing = monthlyData.get(monthKey) || { added: 0, withdrawn: 0, cumulative: 0, label: dateParts[1] };
      existing.added += d.amountAdded || 0;
      existing.withdrawn += d.amountWithdrawn || 0;
      existing.cumulative = d.cumulativeInvested;
      monthlyData.set(monthKey, existing);
    }
  });

  const monthlyArray = Array.from(monthlyData.entries()).map(([key, data]) => ({
    key,
    ...data,
    netChange: data.added - data.withdrawn
  }));

  if (monthlyArray.length === 0) {
    return (
      <View style={{ width, height, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
          No transactions in selected period
        </Text>
      </View>
    );
  }

  const maxAdded = Math.max(1, ...monthlyArray.map(d => d.added));
  const maxWithdrawn = Math.max(0, ...monthlyArray.map(d => d.withdrawn));
  const maxRange = Math.max(maxAdded, maxWithdrawn) || 1;
  const hasWithdrawals = maxWithdrawn > 0;
  
  const barCount = monthlyArray.length;
  const barWidth = 4;
  const totalBarSpace = chartWidth - barWidth;
  const barGap = barCount > 1 ? totalBarSpace / (barCount - 1) : 0;
  const startX = padding.left;
  
  // Baseline position - middle if there are withdrawals, bottom otherwise
  const baselineY = hasWithdrawals 
    ? padding.top + chartHeight / 2 
    : padding.top + chartHeight;

  // Compact format for axis labels
  const formatAxisLabel = (val: number): string => {
    if (Math.abs(val) >= 10000000) return `${(val / 10000000).toFixed(2)}Cr`;
    if (Math.abs(val) >= 100000) return `${(val / 100000).toFixed(1)}L`;
    return val.toLocaleString('en-IN', { maximumFractionDigits: 0 });
  };

  // Y-axis values - show positive for Ins and negative for Outs
  const yAxisValues = hasWithdrawals 
    ? [-maxRange, 0, maxRange] 
    : [0, maxRange / 2, maxRange];

  return (
    <View>
      <Svg width={width} height={height}>
        {/* Y-axis labels and grid lines */}
        {yAxisValues.map((val, i) => {
          // Calculate Y position based on value
          const yPos = hasWithdrawals
            ? baselineY - (val / maxRange) * (chartHeight / 2 - 5)
            : padding.top + chartHeight - (val / maxRange) * (chartHeight - 10);
          const isZeroLine = val === 0;
          return (
            <G key={`axis-${i}`}>
              <Line
                x1={padding.left}
                y1={yPos}
                x2={width - padding.right}
                y2={yPos}
                stroke={isZeroLine ? theme.textTertiary : theme.border}
                strokeWidth={isZeroLine ? 1.5 : 1}
                strokeDasharray={isZeroLine ? "0" : "4,4"}
              />
              <SvgText
                x={padding.left - 4}
                y={yPos + 3}
                fontSize={8}
                fill={theme.textSecondary}
                textAnchor="end"
              >
                {formatAxisLabel(val)}
              </SvgText>
            </G>
          );
        })}
        
        {/* Bars - Green for Ins (up), Red for Outs (down) */}
        {monthlyArray.map((d, i) => {
          const x = startX + i * barGap;
          
          // Calculate heights for additions (green, up) and withdrawals (red, down)
          const addedHeight = hasWithdrawals
            ? (d.added / maxRange) * (chartHeight / 2 - 5)
            : (d.added / maxRange) * (chartHeight - 10);
          const withdrawnHeight = hasWithdrawals
            ? (d.withdrawn / maxRange) * (chartHeight / 2 - 5)
            : 0;
          
          // Y positions
          const addedY = hasWithdrawals
            ? baselineY - addedHeight
            : padding.top + chartHeight - addedHeight;
          const withdrawnY = baselineY;
          
          // Bar paths with rounded corners
          const addedPath = d.added > 0
            ? `M ${x} ${addedY + addedHeight} L ${x} ${addedY + 2} Q ${x} ${addedY} ${x + 2} ${addedY} L ${x + barWidth - 2} ${addedY} Q ${x + barWidth} ${addedY} ${x + barWidth} ${addedY + 2} L ${x + barWidth} ${addedY + addedHeight} Z`
            : '';
          const withdrawnPath = d.withdrawn > 0
            ? `M ${x} ${withdrawnY} L ${x} ${withdrawnY + withdrawnHeight - 2} Q ${x} ${withdrawnY + withdrawnHeight} ${x + 2} ${withdrawnY + withdrawnHeight} L ${x + barWidth - 2} ${withdrawnY + withdrawnHeight} Q ${x + barWidth} ${withdrawnY + withdrawnHeight} ${x + barWidth} ${withdrawnY + withdrawnHeight - 2} L ${x + barWidth} ${withdrawnY} Z`
            : '';
          
          return (
            <G key={d.key}>
              {d.added > 0 ? (
                <Path
                  d={addedPath}
                  fill={theme.success}
                  opacity={0.85}
                />
              ) : null}
              {d.withdrawn > 0 ? (
                <Path
                  d={withdrawnPath}
                  fill={theme.danger}
                  opacity={0.85}
                />
              ) : null}
              {/* Month label */}
              <SvgText
                x={x + barWidth / 2}
                y={height - 6}
                fontSize={8}
                fill={theme.textSecondary}
                textAnchor="middle"
              >
                {d.label}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user, hasPortfolio } = useAuth();
  const navigation = useNavigation<any>();
  const { 
    isGroupHead, 
    members, 
    selectedMemberId, 
    setSelectedMemberId, 
    selectedMemberName,
    groupName,
    groupId,
    isLoading: isFamilyLoading,
  } = useFamily();

  const [showMemberPicker, setShowMemberPicker] = useState(false);
  const [showConsolidated, setShowConsolidated] = useState(false);

  const { data, isLoading, isError, refetch, isRefetching } = useQuery<PortfolioResponse>({
    queryKey: ['/api/portfolio', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      // API call patterns:
      // null = Group Head Self (no invid or group_id)
      // 0 = Full Group Consolidated (send group_id)
      // number = Specific member (send invid)
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        // Consolidated view - send group_id
        if (groupId) {
          url.searchParams.set("group_id", String(groupId));
        }
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        // Specific member - send invid
        url.searchParams.set("invid", String(selectedMemberId));
      }
      // null = self (group head's own), don't send any extra params
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch portfolio");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
    placeholderData: keepPreviousData,
  });

  // Fast XIRR query for Since Inception CAGR using svc=xirr
  const { data: xirrData, isLoading: isXirrLoading } = useQuery<{ 
    sinceInceptionCagr?: string;
  }>({
    queryKey: ['/api/xirr', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/xirr", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) {
          url.searchParams.set("group_id", String(groupId));
        }
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch XIRR");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
  });

  const { data: portfolioSummaryData, isLoading: isSummaryLoading, dataUpdatedAt: summaryUpdatedAt } = useQuery<{
    success: boolean;
    netInvestment?: number;
    totalCurrentValue?: number;
    totalCost?: number;
    absoluteReturn?: number;
    overallXirr?: string;
  }>({
    queryKey: ['/api/portfolio-summary', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio-summary", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) {
          url.searchParams.set("group_id", String(groupId));
        }
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch portfolio summary");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000,
  });

  const { data: sipDataForProjection } = useQuery<{ sipData?: { installment?: string; status?: string }[] }>({
    queryKey: ['/api/sip', user?.usr, selectedMemberId, groupId, 'projection'],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const url = new URL("/api/sip", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) url.searchParams.set("group_id", String(groupId));
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch SIP data");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000,
  });

  const monthlySipAmount = useMemo(() => {
    const sips = sipDataForProjection?.sipData || [];
    const MAX_REASONABLE_INSTALLMENT = 5000000;
    const MAX_REASONABLE_TOTAL = 50000000;
    const parseInstallmentSum = (raw: string | number | undefined): number => {
      if (raw === undefined || raw === null) return 0;
      if (typeof raw === 'number') return Number.isFinite(raw) && raw > 0 ? raw : 0;
      let sum = 0;
      for (const part of String(raw).split(',')) {
        const cleaned = part.replace(/%/g, '').trim();
        if (!cleaned) continue;
        const n = parseFloat(cleaned);
        if (Number.isFinite(n) && n > 0) sum += n;
      }
      return sum;
    };
    let total = 0;
    for (const s of sips) {
      if (s.status !== 'Active') continue;
      const v = parseInstallmentSum(s.installment);
      if (!Number.isFinite(v) || v <= 0 || v > MAX_REASONABLE_INSTALLMENT) continue;
      total += v;
    }
    if (!Number.isFinite(total) || total < 0) return 0;
    if (total > MAX_REASONABLE_TOTAL) return MAX_REASONABLE_TOTAL;
    return total;
  }, [sipDataForProjection]);

  const { data: swpSummary } = useQuery<{ success: boolean; monthlyAmount?: number }>({
    queryKey: ['/api/swp-summary', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const url = new URL("/api/swp-summary", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) url.searchParams.set("group_id", String(groupId));
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch SWP summary");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000,
  });

  const monthlySwpAmount = useMemo(() => {
    const v = Number(swpSummary?.monthlyAmount || 0);
    return Number.isFinite(v) && v > 0 ? v : 0;
  }, [swpSummary]);

  const [showWealthProjection, setShowWealthProjection] = useState(false);

  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const [allocationType, setAllocationType] = useState<AllocationViewType>('subasset');
  const [showAllocationPicker, setShowAllocationPicker] = useState(false);
  const [chartPeriod, setChartPeriod] = useState<ChartPeriodType>('6m');
  const [showChartPeriodPicker, setShowChartPeriodPicker] = useState(false);
  
  const currentChartPeriodLabel = CHART_PERIOD_OPTIONS.find(o => o.value === chartPeriod)?.label || 'YTD';

  const [showSavingsChart, setShowSavingsChart] = useState(false);
  const [valuesHidden, setValuesHidden] = useState(true);

  const { 
    data: wealthChartData, 
    isLoading: isWealthChartLoading, 
    isError: isWealthChartError,
    folioProgress: chartFolioProgress,
    enable: enableWealthChart,
    refresh: refreshWealthChart,
  } = useWealthChart();

  const getChartDates = useMemo(() => {
    const endDate = new Date();
    endDate.setDate(endDate.getDate() - 1);
    
    let startDate = new Date();
    let isMoreThanOneYear = false;
    
    switch (chartPeriod) {
      case 'ytd':
        startDate = new Date(endDate.getFullYear(), 0, 1);
        const ytdMonths = (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24 * 30);
        isMoreThanOneYear = ytdMonths > 12;
        break;
      case '1m':
        startDate.setMonth(startDate.getMonth() - 1);
        isMoreThanOneYear = false;
        break;
      case '3m':
        startDate.setMonth(startDate.getMonth() - 3);
        isMoreThanOneYear = false;
        break;
      case '6m':
        startDate.setMonth(startDate.getMonth() - 6);
        isMoreThanOneYear = false;
        break;
      case '1y':
        startDate.setFullYear(startDate.getFullYear() - 1);
        isMoreThanOneYear = false;
        break;
      case '2y':
        startDate.setFullYear(startDate.getFullYear() - 2);
        isMoreThanOneYear = true;
        break;
      case '3y':
        startDate.setFullYear(startDate.getFullYear() - 3);
        isMoreThanOneYear = true;
        break;
      case '4y':
        startDate.setFullYear(startDate.getFullYear() - 4);
        isMoreThanOneYear = true;
        break;
      case '5y':
        startDate.setFullYear(startDate.getFullYear() - 5);
        isMoreThanOneYear = true;
        break;
      case '10y':
        startDate.setFullYear(startDate.getFullYear() - 10);
        isMoreThanOneYear = true;
        break;
      case 'all':
        startDate = new Date(2010, 0, 1);
        isMoreThanOneYear = true;
        break;
    }
    
    const formatDate = (d: Date) => {
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    };
    
    return {
      startDateFormatted: formatDate(startDate),
      endDateFormatted: formatDate(endDate),
      startDate,
      endDate,
      isMoreThanOneYear,
    };
  }, [chartPeriod]);

  const generateSavingsPatternPDF = useCallback(async () => {
    const chartData = wealthChartData?.chartData || [];
    const startTs = getChartDates.startDate.getTime();
    const endTs = getChartDates.endDate.getTime();
    const filtered = chartData.filter(d => d.dateTimestamp >= startTs && d.dateTimestamp <= endTs);
    if (filtered.length === 0) return;

    const fmtCurr = (n: number) => {
      const abs = Math.abs(n);
      const sign = n < 0 ? '-' : '';
      if (abs >= 10000000) return sign + '\u20B9' + (abs / 10000000).toFixed(4) + ' Cr';
      if (abs >= 100000) return sign + '\u20B9' + (abs / 100000).toFixed(4) + ' L';
      return sign + '\u20B9' + abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const totalAdded = filtered.reduce((s, d) => s + (d.amountAdded || 0), 0);
    const totalWithdrawn = filtered.reduce((s, d) => s + (d.amountWithdrawn || 0), 0);
    const netInvested = filtered.reduce((s, d) => s + (d.netChange || 0), 0);

    const rows = filtered.filter(d => (d.amountAdded || 0) > 0 || (d.amountWithdrawn || 0) > 0).map((d, i) => `
      <tr style="background:${i % 2 === 0 ? '#fff' : '#f8f9fa'}">
        <td style="padding:6px 8px;font-size:11px;">${d.date}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:right;color:#00C896;">${(d.amountAdded || 0) > 0 ? fmtCurr(d.amountAdded!) : '-'}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:right;color:#E53935;">${(d.amountWithdrawn || 0) > 0 ? fmtCurr(d.amountWithdrawn!) : '-'}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:right;">${fmtCurr(d.netChange || 0)}</td>
        <td style="padding:6px 8px;font-size:11px;text-align:right;font-weight:500;">${fmtCurr(d.cumulativeInvested)}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
      <title>Savings Pattern - ${currentChartPeriodLabel}</title>
      <style>body{font-family:Arial,sans-serif;padding:20px;color:#333}
      .header{border-bottom:2px solid #0A4D68;padding-bottom:15px;margin-bottom:20px}
      .title{font-size:18px;font-weight:bold;color:#0A4D68}
      .subtitle{font-size:11px;color:#666;margin-top:4px}
      .summary{display:flex;gap:20px;margin-bottom:20px}
      .sbox{flex:1;background:#f8f9fa;border-radius:8px;padding:12px;text-align:center}
      .sbox .label{font-size:10px;color:#666;text-transform:uppercase}
      .sbox .val{font-size:16px;font-weight:bold;margin-top:4px}
      table{width:100%;border-collapse:collapse;margin-top:10px}
      th{background:#0A4D68;color:#fff;padding:8px;font-size:10px;text-transform:uppercase}
      </style></head><body>
      <div class="header">
        <div class="title">Durga Financial Services</div>
        <div class="subtitle">AMFI Registered Mutual Fund Distributor</div>
      </div>
      <div style="font-size:16px;font-weight:bold;color:#0A4D68;margin-bottom:5px">Savings Pattern Report - ${currentChartPeriodLabel}</div>
      <div style="font-size:11px;color:#666;margin-bottom:15px">${getChartDates.startDateFormatted} to ${getChartDates.endDateFormatted} | Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
      <div class="summary">
        <div class="sbox"><div class="label">Total Invested</div><div class="val" style="color:#00C896">${fmtCurr(totalAdded)}</div></div>
        <div class="sbox"><div class="label">Total Withdrawn</div><div class="val" style="color:#E53935">${fmtCurr(totalWithdrawn)}</div></div>
        <div class="sbox"><div class="label">Net Invested</div><div class="val" style="color:${netInvested >= 0 ? '#00C896' : '#E53935'}">${fmtCurr(netInvested)}</div></div>
      </div>
      <table><thead><tr>
        <th style="text-align:left">Date</th>
        <th style="text-align:right">Invested</th>
        <th style="text-align:right">Withdrawn</th>
        <th style="text-align:right">Net Change</th>
        <th style="text-align:right">Cumulative</th>
      </tr></thead><tbody>${rows}</tbody></table>
      </body></html>`;

    try {
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Savings Pattern - ${currentChartPeriodLabel}` });
    } catch (err) {
      console.error('PDF generation error:', err);
    }
  }, [wealthChartData, getChartDates, currentChartPeriodLabel]);

  const holdings = data?.holdings || [];
  const summary = data?.summary;
  const portfolioCagr = data?.cagr || "0%";
  const portfolioXirr = data?.xirr || "0%";
  
  // New summary fields from updated API
  // Hero metrics prefer the FAST /api/portfolio-summary endpoint so the dashboard
  // can render even when the heavy /api/portfolio holdings call is still in flight
  // (or has timed out for very large consolidated portfolios).
  // Prefer /api/portfolio-summary (ledger-accurate) over /api/portfolio (pandl)
  const costValue = portfolioSummaryData?.totalCost ?? summary?.cost ?? 0;
  const value = portfolioSummaryData?.totalCurrentValue ?? summary?.value ?? 0;
  const computedUnrealised =
    (portfolioSummaryData?.totalCurrentValue ?? 0) -
    (portfolioSummaryData?.totalCost ?? 0);
  const unrealisedGainLoss =
    (portfolioSummaryData?.totalCurrentValue !== undefined &&
    portfolioSummaryData?.totalCost !== undefined
      ? computedUnrealised
      : summary?.unrealisedGainLoss ?? 0);
  const sipFoliosValue = summary?.sipFoliosValue || 0;
  const nonSipFoliosValue = summary?.nonSipFoliosValue || 0;
  const swpFoliosValue = summary?.swpFoliosValue || 0;
  const netInvestment = portfolioSummaryData?.netInvestment ?? summary?.netInvestment ?? 0;
  const absoluteReturn = portfolioSummaryData?.absoluteReturn ?? summary?.absoluteReturn ?? 0;
  const wtAvgDays = summary?.wtAvgDays || 0;
  const holdingsCount = summary?.holdingsCount || holdings.length;
  // True once we have either fast summary OR full holdings data. Used to
  // unblock dashboard render for large portfolios.
  const hasAnyPortfolioData = !!data || !!portfolioSummaryData;
  // Full-screen spinner only while we have NOTHING to show.
  const showFullSpinner = isLoading && isSummaryLoading && !hasAnyPortfolioData;
  // Inline note shown when hero is up but heavy holdings are still loading.
  const isHoldingsLoading = isLoading && !data && hasAnyPortfolioData;
  const isGainPositive = unrealisedGainLoss >= 0;
  const cagrValue = parseNumber(portfolioCagr);
  const isCagrPositive = cagrValue >= 0;

  const wealthProjections = useMemo(() => {
    const currentValue = value || 0;
    const annualRate = 0.12;
    const monthlyRate = annualRate / 12;
    const years = [5, 10, 15, 20];

    return years.map(n => {
      const months = n * 12;
      const lumpsumFV = currentValue * Math.pow(1 + annualRate, n);
      let sipFV = 0;
      if (monthlySipAmount > 0 && monthlyRate > 0) {
        sipFV = monthlySipAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
      }
      let swpFV = 0;
      if (monthlySwpAmount > 0 && monthlyRate > 0) {
        // Future value of an end-of-month withdrawal annuity at the same growth rate.
        swpFV = monthlySwpAmount * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate);
      }
      const total = Math.max(0, lumpsumFV + sipFV - swpFV);
      return { year: n, total };
    });
  }, [value, monthlySipAmount, monthlySwpAmount]);

  const buildAllocation = useCallback((groupByField: 'assettype' | 'schemetype' | 'amc_name') => {
    const allocationMap = new Map<string, number>();
    holdings.forEach(h => {
      const key = h[groupByField] || 'Other';
      const current = allocationMap.get(key) || 0;
      allocationMap.set(key, current + parseNumber(h.cval));
    });

    const total = Array.from(allocationMap.values()).reduce((a, b) => a + b, 0);
    const sorted = Array.from(allocationMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return sorted.map(([name, value], index) => ({
      name,
      value,
      percentage: total > 0 ? (value / total) * 100 : 0,
      color: CHART_COLORS[index % CHART_COLORS.length],
    }));
  }, [holdings]);

  const currentAllocation = useMemo(() => {
    switch (allocationType) {
      case 'asset':
        return buildAllocation('assettype');
      case 'subasset':
        return buildAllocation('schemetype');
      case 'amc':
        return buildAllocation('amc_name');
      default:
        return buildAllocation('assettype');
    }
  }, [allocationType, buildAllocation]);

  const currentAllocationLabel = ALLOCATION_OPTIONS.find(o => o.value === allocationType)?.label || 'Asset Allocation';

  const assetAllocation = buildAllocation('assettype');

  const getRiskLevel = (): string => {
    const equityPercentage = assetAllocation
      .filter(a => a.name.toLowerCase() === 'equity')
      .reduce((sum, a) => sum + a.percentage, 0);
    
    if (equityPercentage >= 80) return 'Aggressive';
    if (equityPercentage >= 60) return 'Moderate-High';
    if (equityPercentage >= 40) return 'Moderate';
    if (equityPercentage >= 20) return 'Conservative';
    return 'Very Low';
  };

  if (!hasPortfolio) {
    return (
      <View style={[styles.container, { backgroundColor: '#FFFFFF' }]}>
        <ScrollView contentContainerStyle={[styles.noPortfolioContent]}>
          <View style={styles.noPortfolioIconContainer}>
            <Feather name="pie-chart" size={80} color="#0A4D68" />
          </View>
          <ThemedText style={styles.noPortfolioWelcome}>
            Welcome, {user?.invname || user?.invemail || "Investor"}
          </ThemedText>
          <ThemedText style={styles.noPortfolioTitle}>No Portfolio Found</ThemedText>
          <ThemedText style={styles.noPortfolioDescription}>
            You don't have any investments yet. Start your investment journey with us to build your portfolio and achieve your financial goals.
          </ThemedText>
          <Pressable
            style={styles.noPortfolioPrimaryButton}
            testID="button-explore-funds"
            onPress={() => navigation.getParent()?.navigate("ScreenerTab")}
          >
            <ThemedText style={styles.noPortfolioPrimaryText}>Explore</ThemedText>
          </Pressable>

          <LinearGradient
            colors={["#0A4D68", "#0D6A8A"] as [string, string]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.promoCard, { width: "100%" }]}
          >
            <View style={styles.promoIconCircle}>
              <Feather name="briefcase" size={24} color="#FFFFFF" />
            </View>
            <ThemedText style={styles.promoTitle}>Open Mutual Fund Account</ThemedText>
            <ThemedText style={styles.promoDescription}>
              Start investing by Opening an account with us in less than 15 minutes. We will help you make sure everything hassle free and secure.
            </ThemedText>
            <Pressable
              style={styles.promoButton}
              onPress={() => {
                pushCrmAction("OPEN_MF_ACCOUNT", user?.invid || user?.usr || "Unknown", user?.invname);
              }}
              testID="button-open-mf-account"
            >
              <ThemedText style={styles.promoButtonText}>Open Now</ThemedText>
            </Pressable>
          </LinearGradient>

          <View style={[styles.promoCard, { width: "100%", backgroundColor: "#1E293B" }]}>
            <View style={[styles.promoIconCircle, { backgroundColor: "rgba(0,200,150,0.2)" }]}>
              <Feather name="trending-up" size={24} color="#00C896" />
            </View>
            <ThemedText style={styles.promoTitle}>New to Investment ?</ThemedText>
            <ThemedText style={styles.promoDescription}>
              Investing in Mutual Fund is easier than you think. Need help ?
            </ThemedText>
            <Pressable
              style={[styles.promoButton, { backgroundColor: "#FFFFFF" }]}
              onPress={() => {
                pushCrmAction("TALK_TO_EXPERT", user?.invid || user?.usr || "Unknown", user?.invname);
              }}
              testID="button-talk-to-expert"
            >
              <ThemedText style={[styles.promoButtonText, { color: "#1E293B" }]}>Talk to Our Expert</ThemedText>
            </Pressable>
          </View>

          <View style={{ paddingTop: Spacing.xl, paddingBottom: Spacing.xl }}>
            <ThemedText style={styles.noPortfolioCompliance}>
              AMFI Registered Mutual Fund Distributor
            </ThemedText>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { backgroundColor: '#FFFFFF' }]}
    >
      {isFamilyLoading ? (
        <View style={[styles.stickyMemberSelector, { backgroundColor: 'transparent' }]}>
          <View style={[styles.memberSelector, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <View style={styles.memberSelectorContent}>
              <Feather name="user" size={18} color={theme.primary} />
              <ThemedText
                style={[styles.memberSelectorText, { color: theme.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {user?.invname ? `${user.invname} (GH)` : "Loading..."}
              </ThemedText>
            </View>
            <ActivityIndicator size="small" color={theme.textSecondary} />
          </View>
        </View>
      ) : isGroupHead ? (
        <View style={[styles.stickyMemberSelector, { backgroundColor: 'transparent' }]}>
          <Pressable
            style={[styles.memberSelector, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            onPress={() => setShowMemberPicker(true)}
          >
            <View style={styles.memberSelectorContent}>
              <Feather name={selectedMemberId === null ? "user" : selectedMemberId === 0 ? "users" : "user"} size={18} color={theme.primary} />
              <ThemedText
                style={[styles.memberSelectorText, { color: theme.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {selectedMemberName}
              </ThemedText>
            </View>
            <Feather name="chevron-down" size={20} color={theme.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <View style={[styles.stickyMemberSelector, { backgroundColor: 'transparent' }]}>
          <View style={[styles.memberSelector, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <View style={styles.memberSelectorContent}>
              <Feather name="user" size={18} color={theme.primary} />
              <ThemedText
                style={[styles.memberSelectorText, { color: theme.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {user?.invname || "My Portfolio"}
              </ThemedText>
            </View>
          </View>
        </View>
      )}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Spacing.lg,
            paddingBottom: Spacing.xl,
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      >
        {showFullSpinner ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={theme.primary} />
            <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
              Loading portfolio...
            </ThemedText>
          </View>
        ) : isError && !hasAnyPortfolioData ? (
          <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Feather name="alert-circle" size={48} color={theme.danger} />
            <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
              Unable to load portfolio
            </ThemedText>
            <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              Pull down to refresh and try again.
            </ThemedText>
          </View>
        ) : holdings.length === 0 && value === 0 ? (
          <>
            <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Feather name="briefcase" size={56} color={theme.textTertiary} />
              <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
                Connect your portfolio to get started
              </ThemedText>
              <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Your investments will appear here once you start investing.
              </ThemedText>
            </View>

            <LinearGradient
              colors={["#0A4D68", "#0D6A8A"] as [string, string]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.promoCard, { width: "100%" }]}
            >
              <View style={styles.promoIconCircle}>
                <Feather name="briefcase" size={24} color="#FFFFFF" />
              </View>
              <ThemedText style={styles.promoTitle}>Open Mutual Fund Account</ThemedText>
              <ThemedText style={styles.promoDescription}>
                Start investing by Opening an account with us in less than 15 minutes. We will help you make sure everything hassle free and secure.
              </ThemedText>
              <Pressable
                style={styles.promoButton}
                onPress={() => {
                  pushCrmAction("OPEN_MF_ACCOUNT", user?.invid || user?.usr || "Unknown", user?.invname);
                }}
                testID="button-open-mf-account-empty"
              >
                <ThemedText style={styles.promoButtonText}>Open Now</ThemedText>
              </Pressable>
            </LinearGradient>

            <View style={[styles.promoCard, { width: "100%", backgroundColor: "#1E293B" }]}>
              <View style={[styles.promoIconCircle, { backgroundColor: "rgba(0,200,150,0.2)" }]}>
                <Feather name="trending-up" size={24} color="#00C896" />
              </View>
              <ThemedText style={styles.promoTitle}>New to Investment ?</ThemedText>
              <ThemedText style={styles.promoDescription}>
                Investing in Mutual Fund is easier than you think. Need help ?
              </ThemedText>
              <Pressable
                style={[styles.promoButton, { backgroundColor: "#FFFFFF" }]}
                onPress={() => {
                  pushCrmAction("TALK_TO_EXPERT", user?.invid || user?.usr || "Unknown", user?.invname);
                }}
                testID="button-talk-to-expert-empty"
              >
                <ThemedText style={[styles.promoButtonText, { color: "#1E293B" }]}>Talk to Our Expert</ThemedText>
              </Pressable>
            </View>
          </>
        ) : (
          <>

          <LinearGradient
            colors={Gradients.primary as [string, string]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.heroCard, { borderWidth: 0 }]}
          >
            <View style={styles.heroHeaderRow}>
              <Pressable
                style={{ flex: 1, minWidth: 0, marginRight: 8 }}
                onPress={() => navigation.navigate('FolioDetails')}
              >
                <View style={styles.heroLabelRow}>
                  <ThemedText
                    style={[styles.heroLabel, { color: "rgba(255,255,255,0.8)", flexShrink: 1 }]}
                    numberOfLines={2}
                  >
                    Portfolio Value
                    {absoluteReturn !== 0 && !valuesHidden ? (
                      <ThemedText style={[styles.heroAbsReturn, { color: absoluteReturn >= 0 ? "#A7F3D0" : "#FCA5A5" }]}>
                        {` (Abs Returns: ${absoluteReturn >= 0 ? '+' : ''}${absoluteReturn.toFixed(2)}%)`}
                      </ThemedText>
                    ) : null}
                  </ThemedText>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setValuesHidden(!valuesHidden)}
                hitSlop={12}
                style={{ paddingHorizontal: 8, paddingVertical: 4 }}
              >
                <Feather name={valuesHidden ? "eye-off" : "eye"} size={20} color="rgba(255,255,255,0.9)" />
              </Pressable>
              <Pressable onPress={() => navigation.navigate('FolioDetails')} hitSlop={8}>
                <Feather name="chevron-right" size={20} color="rgba(255,255,255,0.8)" />
              </Pressable>
            </View>
            <View style={styles.heroValueRow}>
              <ThemedText style={[styles.heroValue, { color: "#FFFFFF" }]}>
                {valuesHidden ? "₹ ••••••" : formatCurrency(value)}
              </ThemedText>
            </View>
            <ThemedText style={[styles.heroGainLoss, { color: isGainPositive ? "#A7F3D0" : "#FCA5A5" }]}>
              {valuesHidden ? "(Curr P&L: ••••••)" : `(Curr P&L: ${unrealisedGainLoss >= 0 ? '+' : ''}${formatCurrency(unrealisedGainLoss)})`}
            </ThemedText>
            {summaryUpdatedAt ? (
              <View style={styles.heroUpdatedRow}>
                <Feather name="check-circle" size={11} color="rgba(255,255,255,0.7)" />
                <ThemedText style={styles.heroUpdatedText}>
                  {`Updated ${formatUpdatedAt(summaryUpdatedAt)}`}
                </ThemedText>
              </View>
            ) : null}
            
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.2)' }]}>
                <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)" }]}>
                  Units Avg Age
                </ThemedText>
                <ThemedText style={[styles.metricValue, { color: "#FFFFFF" }]}>
                  {(wtAvgDays / 365).toFixed(2)} Yrs
                </ThemedText>
                <ThemedText style={{ fontSize: 9, color: "rgba(255,255,255,0.65)", marginTop: 2 }}>
                  Σ(Cost × Days) ÷ Σ(Cost)
                </ThemedText>
              </View>
              <View style={[styles.metricCard, { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.2)', justifyContent: 'flex-start' }]}>
                <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)" }]}>
                  Cost of Bal Units
                </ThemedText>
                <ThemedText style={[styles.metricValue, { color: "#FFFFFF" }]}>
                  {valuesHidden ? "₹ ••••••" : formatCurrency(costValue)}
                </ThemedText>
              </View>
              <View style={[styles.metricCard, { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.2)' }]}>
                <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)" }]}>
                  Unrealised CAGR
                </ThemedText>
                <ThemedText style={[styles.metricValue, { color: isCagrPositive ? "#A7F3D0" : "#FCA5A5" }]}>
                  {portfolioCagr} p.a.
                </ThemedText>
              </View>
              <Pressable 
                style={[styles.metricCard, styles.metricCardClickable, { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.2)' }]}
                onPress={() => setShowConsolidated(!showConsolidated)}
              >
                <View style={styles.metricCardContent}>
                  <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)" }]}>
                    Consolidated{'\n'}XIRR
                  </ThemedText>
                </View>
                <Feather name={showConsolidated ? "chevron-up" : "chevron-down"} size={20} color="rgba(255,255,255,0.7)" />
              </Pressable>
            </View>
            {showConsolidated ? (
              <View style={[styles.metricCard, styles.metricCardFull, { backgroundColor: 'rgba(255,255,255,0.15)', borderColor: 'rgba(255,255,255,0.2)', marginHorizontal: 0 }]}>
                <View style={{ gap: Spacing.sm }}>
                  <Pressable style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm }} onPress={() => navigation.navigate('InvestedNetBreakdown')}>
                    <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)", flex: 1, flexShrink: 1 }]} numberOfLines={2}>Total Net Investment</ThemedText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                      <ThemedText style={[styles.metricValue, { color: "#FFFFFF" }]}>
                        {formatCurrency(netInvestment)}
                      </ThemedText>
                      <Feather name="chevron-right" size={16} color="rgba(255,255,255,0.7)" />
                    </View>
                  </Pressable>
                  <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm }}>
                    <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)", flex: 1, flexShrink: 1 }]} numberOfLines={2}>Overall XIRR (Since Inception)</ThemedText>
                    {isXirrLoading && !(xirrData?.sinceInceptionCagr && xirrData.sinceInceptionCagr !== "0%") ? (
                      <ActivityIndicator size="small" color="#A7F3D0" />
                    ) : (
                      <ThemedText style={[styles.metricValue, { color: parseFloat(xirrData?.sinceInceptionCagr || "0") >= 0 ? "#A7F3D0" : "#FCA5A5", flexShrink: 0 }]} numberOfLines={1}>
                        {xirrData?.sinceInceptionCagr && xirrData.sinceInceptionCagr !== "0%" ? xirrData.sinceInceptionCagr : "0%"} p.a.
                      </ThemedText>
                    )}
                  </View>
                  <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.2)' }} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm }}>
                    <ThemedText style={[styles.metricLabel, { color: "rgba(255,255,255,0.75)", flex: 1, flexShrink: 1 }]} numberOfLines={2}>Absolute Return (Curr Units)</ThemedText>
                    <ThemedText style={[styles.metricValue, { color: absoluteReturn >= 0 ? "#A7F3D0" : "#FCA5A5", flexShrink: 0 }]} numberOfLines={1}>
                      {absoluteReturn >= 0 ? "+" : ""}{absoluteReturn.toFixed(2)}%
                    </ThemedText>
                  </View>
                </View>
              </View>
            ) : null}
          </LinearGradient>

          {isHoldingsLoading ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginTop: 8,
                borderRadius: 10,
                backgroundColor: `${theme.primary}0F`,
                borderWidth: 1,
                borderColor: `${theme.primary}33`,
              }}
            >
              <ActivityIndicator size="small" color={theme.primary} />
              <ThemedText style={{ flex: 1, fontSize: 12, color: theme.textSecondary }}>
                Loading detailed holdings & allocation…
              </ThemedText>
            </View>
          ) : null}

          <Modal
            visible={showMemberPicker}
            transparent
            animationType="fade"
            onRequestClose={() => setShowMemberPicker(false)}
          >
            <Pressable 
              style={styles.modalOverlay}
              onPress={() => setShowMemberPicker(false)}
            >
              <View style={[styles.pickerContainer, { backgroundColor: theme.cardBackground }]}>
                <ThemedText style={[styles.pickerTitle, { color: theme.text }]}>
                  Select Member
                </ThemedText>
                <ScrollView
                  style={styles.pickerScroll}
                  contentContainerStyle={styles.pickerScrollContent}
                  showsVerticalScrollIndicator
                  bounces={false}
                  nestedScrollEnabled
                >
                  <Pressable
                    style={({ pressed }) => [
                      styles.pickerOption,
                      { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                      selectedMemberId === null && { backgroundColor: theme.backgroundSecondary },
                    ]}
                    onPress={() => {
                      setSelectedMemberId(null);
                      setShowMemberPicker(false);
                    }}
                  >
                    <View style={styles.memberOptionContent}>
                      <Feather name="user" size={16} color={theme.primary} />
                      <ThemedText style={[
                        styles.pickerOptionText, 
                        { color: selectedMemberId === null ? theme.primary : theme.text, marginLeft: 8 }
                      ]}>
                        {user?.invname || "My Portfolio"} (GH)
                      </ThemedText>
                    </View>
                    {selectedMemberId === null ? (
                      <Feather name="check" size={18} color={theme.primary} />
                    ) : null}
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.pickerOption,
                      { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                      selectedMemberId === 0 && { backgroundColor: theme.backgroundSecondary },
                    ]}
                    onPress={() => {
                      setSelectedMemberId(0);
                      setShowMemberPicker(false);
                    }}
                  >
                    <View style={styles.memberOptionContent}>
                      <Feather name="users" size={16} color={theme.primary} />
                      <ThemedText style={[
                        styles.pickerOptionText, 
                        { color: selectedMemberId === 0 ? theme.primary : theme.text, marginLeft: 8 }
                      ]}>
                        {groupName} (Consolidated)
                      </ThemedText>
                    </View>
                    {selectedMemberId === 0 ? (
                      <Feather name="check" size={18} color={theme.primary} />
                    ) : null}
                  </Pressable>
                  {members.map((member) => (
                    <Pressable
                      key={member.invid}
                      style={({ pressed }) => [
                        styles.pickerOption,
                        { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                        selectedMemberId === member.invid && { backgroundColor: theme.backgroundSecondary },
                      ]}
                      onPress={() => {
                        setSelectedMemberId(member.invid);
                        setShowMemberPicker(false);
                      }}
                    >
                      <View style={styles.memberOptionContent}>
                        <Feather name="user" size={16} color={theme.textSecondary} />
                        <ThemedText style={[
                          styles.pickerOptionText, 
                          { color: selectedMemberId === member.invid ? theme.primary : theme.text, marginLeft: 8 }
                        ]}>
                          {member.invname} (Member)
                        </ThemedText>
                      </View>
                      {selectedMemberId === member.invid ? (
                        <Feather name="check" size={18} color={theme.primary} />
                      ) : null}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </Modal>

          {value > 0 ? (
            <View style={[styles.chartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Pressable
                style={styles.dropdownHeader}
                onPress={() => setShowWealthProjection(!showWealthProjection)}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name="trending-up" size={18} color={theme.primary} />
                  <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
                    Wealth Projection
                  </ThemedText>
                </View>
                <Feather name={showWealthProjection ? "chevron-up" : "chevron-down"} size={20} color={theme.textSecondary} />
              </Pressable>
              {showWealthProjection ? (
                <View style={{ marginTop: Spacing.sm }}>
                  <ThemedText style={{ fontSize: 11, color: theme.textTertiary, marginBottom: Spacing.sm }}>
                    Based on current portfolio ({formatCurrency(value)}) + monthly SIP ({formatCurrency(monthlySipAmount)}){monthlySwpAmount > 0 ? ` − monthly SWP (${formatCurrency(monthlySwpAmount)})` : ''}
                  </ThemedText>
                  <View style={styles.projectionGrid}>
                    {wealthProjections.map(p => (
                      <View key={p.year} style={[styles.projectionCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                        <ThemedText style={[styles.projectionYear, { color: theme.textSecondary }]}>
                          {p.year}Y FV
                        </ThemedText>
                        <ThemedText style={[styles.projectionValue, { color: theme.primary }]}>
                          {formatCurrency(p.total)}
                        </ThemedText>
                      </View>
                    ))}
                  </View>
                  <ThemedText style={{ fontSize: 10, color: theme.textTertiary, marginTop: Spacing.sm, fontStyle: 'italic' }}>
                    Default projected ROI is 12% p.a. Projections are indicative and based on assumed constant returns. Actual returns may vary.
                  </ThemedText>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={[styles.chartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Pressable 
              style={styles.dropdownHeader}
              onPress={() => {
                const next = !showSavingsChart;
                setShowSavingsChart(next);
                if (next) enableWealthChart();
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="bar-chart-2" size={18} color={theme.primary} />
                <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
                  Your Savings Pattern ({currentChartPeriodLabel})
                </ThemedText>
              </View>
              <Feather name={showSavingsChart ? "chevron-up" : "chevron-down"} size={20} color={theme.textSecondary} />
            </Pressable>
            {showSavingsChart ? (
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 4, marginTop: Spacing.xs }}>
                <Pressable onPress={() => setShowChartPeriodPicker(true)} style={styles.pdfIconButton}>
                  <Feather name="calendar" size={16} color={theme.primary} />
                </Pressable>
                <Pressable onPress={generateSavingsPatternPDF} style={styles.pdfIconButton}>
                  <Feather name="download" size={16} color={theme.primary} />
                </Pressable>
              </View>
            ) : null}
            {showSavingsChart ? (
              <>
                {isWealthChartError ? (
                  <Pressable
                    onPress={() => refreshWealthChart()}
                    style={{ width: Dimensions.get('window').width - Spacing.lg * 4 - 8, height: 140, justifyContent: 'center', alignItems: 'center' }}
                  >
                    <Feather name="refresh-cw" size={20} color={theme.primary} />
                    <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 8 }}>
                      Tap to retry
                    </Text>
                  </Pressable>
                ) : (
                  <PerformanceLineChart 
                    theme={theme} 
                    chartData={wealthChartData?.chartData || []}
                    isLoading={isWealthChartLoading}
                    startDate={getChartDates.startDate}
                    endDate={getChartDates.endDate}
                    folioProgress={chartFolioProgress}
                  />
                )}
                <View style={styles.chartStatsRow}>
                  <View style={styles.chartStatItem}>
                    <ThemedText style={[styles.chartStatLabel, { color: theme.textSecondary }]}>
                      Start Date
                    </ThemedText>
                    <ThemedText style={[styles.chartStatValue, { color: theme.text }]}>
                      {getChartDates.startDateFormatted}
                    </ThemedText>
                  </View>
                  <View style={[styles.chartStatItem, styles.chartStatCenter]}>
                    <ThemedText style={[styles.chartStatLabel, { color: theme.textSecondary }]}>
                      Net Invested
                    </ThemedText>
                    <ThemedText style={[styles.chartStatValue, { color: theme.success }]}>
                      {(() => {
                        if (chartPeriod === 'all' && wealthChartData?.summary?.investedNet !== undefined) {
                          return formatCurrency(wealthChartData.summary.investedNet);
                        }
                        const chartData = wealthChartData?.chartData || [];
                        const startTs = getChartDates.startDate.getTime();
                        const endTs = getChartDates.endDate.getTime();
                        const filtered = chartData.filter(d => d.dateTimestamp >= startTs && d.dateTimestamp <= endTs);
                        const totalNetInvested = filtered.reduce((sum, d) => sum + (d.netChange || 0), 0);
                        return formatCurrency(totalNetInvested);
                      })()}
                    </ThemedText>
                  </View>
                  <View style={[styles.chartStatItem, styles.chartStatRight]}>
                    <ThemedText style={[styles.chartStatLabel, { color: theme.textSecondary }]}>
                      Curr Date
                    </ThemedText>
                    <ThemedText style={[styles.chartStatValue, { color: theme.text }]}>
                      {getChartDates.endDateFormatted}
                    </ThemedText>
                  </View>
                </View>
              </>
            ) : null}
          </View>

          <Modal
            visible={showChartPeriodPicker}
            transparent
            animationType="fade"
            onRequestClose={() => setShowChartPeriodPicker(false)}
          >
            <Pressable 
              style={styles.modalOverlay}
              onPress={() => setShowChartPeriodPicker(false)}
            >
              <View style={[styles.pickerContainer, { backgroundColor: theme.cardBackground }]}>
                <ThemedText style={[styles.pickerTitle, { color: theme.text }]}>
                  Select Period
                </ThemedText>
                <ScrollView
                  style={styles.pickerScroll}
                  contentContainerStyle={styles.pickerScrollContent}
                  showsVerticalScrollIndicator
                  bounces={false}
                  nestedScrollEnabled
                >
                  {CHART_PERIOD_OPTIONS.map((option) => (
                    <Pressable
                      key={option.value}
                      style={({ pressed }) => [
                        styles.pickerOption,
                        { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                        chartPeriod === option.value && { backgroundColor: theme.backgroundSecondary },
                      ]}
                      onPress={() => {
                        setChartPeriod(option.value);
                        setShowChartPeriodPicker(false);
                      }}
                    >
                      <ThemedText style={[
                        styles.pickerOptionText, 
                        { color: chartPeriod === option.value ? theme.primary : theme.text }
                      ]}>
                        {option.label}
                      </ThemedText>
                      {chartPeriod === option.value ? (
                        <Feather name="check" size={18} color={theme.primary} />
                      ) : null}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </Pressable>
          </Modal>

          <View style={[styles.chartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Pressable 
              style={styles.dropdownHeader}
              onPress={() => setShowAllocationPicker(true)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="pie-chart" size={18} color={theme.primary} />
                <ThemedText style={[styles.chartTitle, { color: theme.text }]}>
                  {currentAllocationLabel}
                </ThemedText>
              </View>
              <Feather name="chevron-down" size={20} color={theme.textSecondary} />
            </Pressable>
            <View style={styles.donutContainer}>
              <DonutChart data={currentAllocation} size={140} />
              <View style={styles.legendContainer}>
                {currentAllocation.map((item, index) => (
                  <View key={index} style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                    <ThemedText style={[styles.legendLabel, { color: theme.textSecondary }]} numberOfLines={1}>
                      {item.name}
                    </ThemedText>
                    <ThemedText style={[styles.legendValue, { color: theme.text }]}>
                      {item.percentage.toFixed(2)}%
                    </ThemedText>
                  </View>
                ))}
              </View>
            </View>
          </View>

          <Modal
            visible={showAllocationPicker}
            transparent
            animationType="fade"
            onRequestClose={() => setShowAllocationPicker(false)}
          >
            <Pressable 
              style={styles.modalOverlay}
              onPress={() => setShowAllocationPicker(false)}
            >
              <View style={[styles.pickerContainer, { backgroundColor: theme.cardBackground }]}>
                {ALLOCATION_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    style={({ pressed }) => [
                      styles.pickerOption,
                      { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                      allocationType === option.value && { backgroundColor: theme.backgroundSecondary },
                    ]}
                    onPress={() => {
                      setAllocationType(option.value);
                      setShowAllocationPicker(false);
                    }}
                  >
                    <ThemedText style={[
                      styles.pickerOptionText, 
                      { color: allocationType === option.value ? theme.primary : theme.text }
                    ]}>
                      {option.label}
                    </ThemedText>
                    {allocationType === option.value ? (
                      <Feather name="check" size={18} color={theme.primary} />
                    ) : null}
                  </Pressable>
                ))}
              </View>
            </Pressable>
          </Modal>

          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  stickyMemberSelector: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing["3xl"],
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
  },
  heroCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  heroLabel: {
    ...Typography.small,
  },
  heroLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  heroAbsReturn: {
    fontSize: 13,
    fontWeight: '600',
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
  },
  heroValue: {
    ...Typography.hero,
  },
  heroGainLoss: {
    ...Typography.body,
    fontWeight: "600",
  },
  heroUpdatedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  heroUpdatedText: {
    fontSize: 11,
    fontWeight: "500",
    color: "rgba(255,255,255,0.7)",
  },
  changeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  changeText: {
    ...Typography.body,
    fontWeight: "600",
  },
  changeLabel: {
    ...Typography.small,
    marginLeft: Spacing.xs,
  },
  chartCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 0,
    gap: Spacing.md,
    overflow: 'hidden',
  },
  chartTitle: {
    ...Typography.h4,
  },
  projectionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  projectionCard: {
    flex: 1,
    minWidth: "45%",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  projectionYear: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 4,
  },
  projectionValue: {
    fontSize: 15,
    fontWeight: "700",
  },
  chartStatsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.05)",
  },
  chartStatItem: {
    flex: 1,
  },
  chartStatCenter: {
    alignItems: "center",
  },
  chartStatRight: {
    alignItems: "flex-end",
  },
  chartStatLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  chartStatValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  donutContainer: {
    alignItems: "center",
    gap: Spacing.md,
  },
  legendContainer: {
    width: "100%",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendLabel: {
    flex: 1,
    ...Typography.caption,
  },
  legendValue: {
    ...Typography.caption,
    fontWeight: "600",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  statCard: {
    flex: 1,
    minWidth: "45%",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 0,
    gap: Spacing.xs,
  },
  statLabel: {
    ...Typography.caption,
  },
  statValue: {
    ...Typography.h3,
    fontWeight: "700",
  },
  emptyState: {
    padding: Spacing["3xl"],
    borderRadius: BorderRadius.sm,
    borderWidth: 0,
    alignItems: "center",
    gap: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
  chartTitleRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  pdfIconButton: {
    padding: 8,
    marginLeft: 4,
  },
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  pickerContainer: {
    width: "100%",
    maxWidth: 320,
    maxHeight: "80%",
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
    flexShrink: 1,
  },
  pickerScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  pickerScrollContent: {
    paddingBottom: Spacing.sm,
  },
  pickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.05)",
  },
  pickerOptionText: {
    ...Typography.body,
  },
  pickerTitle: {
    ...Typography.h4,
    padding: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  memberSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 0,
  },
  memberSelectorContent: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  memberSelectorText: {
    ...Typography.body,
    fontWeight: "600",
    flexShrink: 1,
  },
  memberOptionContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroStatsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
  },
  heroStatItem: {
    flex: 1,
    alignItems: "center",
  },
  heroStatLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  heroStatValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  heroDivider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  investmentBreakdown: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    gap: Spacing.sm,
  },
  breakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  breakdownLabel: {
    ...Typography.small,
  },
  breakdownValue: {
    ...Typography.body,
    fontWeight: "600",
  },
  metricsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
    alignItems: "stretch",
  },
  metricCard: {
    width: "48%",
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    gap: Spacing.xs,
    justifyContent: "space-between",
    borderWidth: 1,
  },
  metricCardClickable: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metricCardFull: {
    width: "100%",
  },
  metricCardContent: {
    flex: 1,
    gap: Spacing.xs,
  },
  metricCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  metricLabel: {
    ...Typography.caption,
  },
  metricValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  noPortfolioContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["2xl"],
    paddingBottom: Spacing["2xl"],
    alignItems: "center",
  },
  noPortfolioIconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "#F8F9FA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing["2xl"],
  },
  noPortfolioWelcome: {
    fontSize: 14,
    color: "#848E9C",
    marginBottom: Spacing.sm,
  },
  noPortfolioTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1E2329",
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  noPortfolioDescription: {
    fontSize: 15,
    color: "#848E9C",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: Spacing["3xl"],
    paddingHorizontal: Spacing.lg,
  },
  noPortfolioPrimaryButton: {
    backgroundColor: "#0A4D68",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.lg,
    width: "100%",
    alignItems: "center",
  },
  noPortfolioPrimaryText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  noPortfolioSecondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["2xl"],
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: "#0A4D68",
    width: "100%",
  },
  noPortfolioSecondaryText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#0A4D68",
  },
  noPortfolioCompliance: {
    fontSize: 12,
    color: "#848E9C",
    textAlign: "center",
  },
  promoCard: {
    borderRadius: BorderRadius.sm,
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  promoIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  promoTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  promoDescription: {
    fontSize: 13,
    color: "rgba(255,255,255,0.75)",
    lineHeight: 19,
  },
  promoButton: {
    backgroundColor: "#FFFFFF",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.xs,
    alignSelf: "flex-start",
    marginTop: Spacing.sm,
  },
  promoButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0A4D68",
  },
});

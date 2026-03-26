import React, { useState, useRef, useLayoutEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";

interface XIRRResponse {
  success: boolean;
  sinceInceptionCagr: string;
  assets: Record<string, string>;
}

interface PortfolioHolding {
  folio: string;
  schemename: string;
  assettype: string;
  subassettype?: string;
  pur: string | number;
  cval: string | number;
  pl: string | number;
  balunits?: string | number;
  cagr?: string | number;
  xirr?: string | number;
  abs?: string | number;
}

interface PortfolioResponse {
  success?: boolean;
  holdings?: PortfolioHolding[];
  summary?: {
    totalRedemption: number;
    totalDivp: number;
    totalPurchase: number;
    totalSwitchIn: number;
    totalSwitchOut: number;
    totalDivr: number;
    netInvestment: number;
    investedNet: number;
  };
}

interface HoldingItem {
  schemeName: string;
  folio: string;
  invested: number;
  withdrawn: number;
  net: number;
  currentValue: number;
  units: number;
  cagr: number;
  gain: number;
  gainPercent: number;
  xirr: number;
}

interface AssetData {
  invested: number;
  withdrawn: number;
  currentValue: number;
  holdings: HoldingItem[];
}

const formatIndianNumber = (num: number): string => {
  if (num === 0) return "0";
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  
  if (absNum >= 10000000) {
    return (isNegative ? "-" : "") + (absNum / 10000000).toFixed(2) + " Cr";
  } else if (absNum >= 100000) {
    return (isNegative ? "-" : "") + (absNum / 100000).toFixed(2) + " L";
  } else if (absNum >= 1000) {
    return (isNegative ? "-" : "") + (absNum / 1000).toFixed(2) + " K";
  }
  return (isNegative ? "-" : "") + absNum.toFixed(0);
};

const formatCurrency = (num: number): string => {
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  let formatted: string;
  if (absNum >= 10000000) {
    formatted = (absNum / 10000000).toFixed(2) + " Cr";
  } else if (absNum >= 100000) {
    formatted = (absNum / 100000).toFixed(2) + " L";
  } else if (absNum >= 1000) {
    formatted = (absNum / 1000).toFixed(2) + " K";
  } else {
    formatted = absNum.toFixed(2);
  }
  return (isNegative ? "-" : "") + formatted;
};

const parseNum = (val: any): number => {
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    return parseFloat(val.replace(/,/g, '')) || 0;
  }
  return 0;
};

const ASSET_COLORS: Record<string, string> = {
  "Equity": "#10B981",
  "Debt": "#3B82F6",
  "Hybrid": "#8B5CF6",
  "Liquid": "#06B6D4",
  "Others - Mutual Funds": "#F59E0B",
  "Other": "#6B7280",
};

const getAssetColor = (assetType: string): string => {
  return ASSET_COLORS[assetType] || ASSET_COLORS["Other"];
};

export default function AssetwisePerformanceScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId, selectedMemberName } = useFamily();
  const [expandedAssets, setExpandedAssets] = useState<Set<string>>(new Set());
  const scrollViewRef = useRef<ScrollView>(null);

  const buildQueryParams = () => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
      params.invid = String(selectedMemberId);
    }
    return params;
  };

  const { data: xirrData, isLoading: xirrLoading, isError: xirrError } = useQuery<XIRRResponse>({
    queryKey: ["/api/xirr", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const baseUrl = getApiUrl();
      const url = new URL("/api/xirr", baseUrl);
      const params = buildQueryParams();
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch XIRR");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
  });

  const { data: portfolioData, isLoading: portfolioLoading } = useQuery<PortfolioResponse>({
    queryKey: ["/api/portfolio", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const baseUrl = getApiUrl();
      const url = new URL("/api/portfolio", baseUrl);
      const params = buildQueryParams();
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch portfolio");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
  });

  const overallXirr = xirrData?.sinceInceptionCagr || "0%";
  const assetXirr = xirrData?.assets || {};
  
  const assetBreakdown: Record<string, AssetData> = {};
  let totalInvested = 0;
  let totalWithdrawn = 0;
  let totalCurrentValue = 0;

  if (portfolioData?.holdings && portfolioData.holdings.length > 0) {
    portfolioData.holdings.forEach((holding) => {
      const assetType = holding.assettype || "Other";
      const invested = parseNum(holding.pur);
      const currentValue = parseNum(holding.cval);
      const gain = parseNum(holding.pl);
      const units = parseNum(holding.balunits);
      const cagr = parseNum(holding.cagr);
      const xirr = parseNum(holding.xirr);
      const net = invested;
      const withdrawn = 0;
      const gainPercent = net > 0 ? (gain / net) * 100 : 0;

      if (!assetBreakdown[assetType]) {
        assetBreakdown[assetType] = {
          invested: 0,
          withdrawn: 0,
          currentValue: 0,
          holdings: [],
        };
      }

      assetBreakdown[assetType].invested += invested;
      assetBreakdown[assetType].withdrawn += withdrawn;
      assetBreakdown[assetType].currentValue += currentValue;
      assetBreakdown[assetType].holdings.push({
        schemeName: holding.schemename,
        folio: holding.folio,
        schmid: holding.schmid || holding.schemeid || '',
        invested,
        withdrawn,
        net,
        currentValue,
        units,
        cagr,
        gain,
        gainPercent,
        xirr,
        sip: holding.sip === true || holding.sip === "true" || holding.sip === "1" || holding.sip === 1,
        stp: holding.stp === true || holding.stp === "true" || holding.stp === "1" || holding.stp === 1,
        swp: holding.swp === true || holding.swp === "true" || holding.swp === "1" || holding.swp === 1,
      });

      totalInvested += invested;
      totalWithdrawn += withdrawn;
      totalCurrentValue += currentValue;
    });
  }

  const assetEntries = Object.entries(assetXirr)
    .filter(([_, value]) => value && value.trim() !== "")
    .sort((a, b) => {
      const xirrA = parseFloat(a[1].replace("%", "")) || 0;
      const xirrB = parseFloat(b[1].replace("%", "")) || 0;
      return xirrB - xirrA;
    });

  const toggleExpand = (assetType: string) => {
    setExpandedAssets((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(assetType)) {
        newSet.delete(assetType);
      } else {
        newSet.add(assetType);
      }
      return newSet;
    });
  };

  const navigation = useNavigation();

  const generatePDF = useCallback(async () => {
    try {
      const now = new Date();
      const dateStr = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
      
      const formatFullNumber = (num: number): string => {
        if (num === 0) return "0.00";
        const isNegative = num < 0;
        const absNum = Math.abs(num);
        if (absNum >= 10000000) {
          return (isNegative ? "-" : "") + (absNum / 10000000).toFixed(2) + " Cr";
        } else if (absNum >= 100000) {
          return (isNegative ? "-" : "") + (absNum / 100000).toFixed(2) + " L";
        } else if (absNum >= 1000) {
          return (isNegative ? "-" : "") + (absNum / 1000).toFixed(2) + " K";
        }
        return (isNegative ? "-" : "") + absNum.toFixed(2);
      };

      let assetRowsHtml = '';
      Object.entries(assetBreakdown).forEach(([assetType, data]) => {
        const assetXirrVal = assetXirr[assetType] || '-';
        const assetGain = data.currentValue - data.invested;
        const assetGainPercent = data.invested > 0 ? (assetGain / data.invested) * 100 : 0;
        
        assetRowsHtml += `
          <tr class="asset-header">
            <td colspan="2"><strong>${assetType}</strong></td>
            <td style="text-align: right;"><strong>₹${formatFullNumber(data.invested)}</strong></td>
            <td style="text-align: right;"><strong>₹${formatFullNumber(data.currentValue)}</strong></td>
            <td style="text-align: right; color: ${assetGain >= 0 ? '#00C896' : '#E53935'};"><strong>${assetGain >= 0 ? '+' : ''}₹${formatFullNumber(assetGain)}</strong></td>
            <td style="text-align: right; color: ${assetGainPercent >= 0 ? '#00C896' : '#E53935'};"><strong>${assetGainPercent >= 0 ? '+' : ''}${assetGainPercent.toFixed(2)}%</strong></td>
            <td style="text-align: right;"><strong>${assetXirrVal}</strong></td>
          </tr>
        `;
        
        data.holdings.forEach((holding) => {
          assetRowsHtml += `
            <tr class="holding-row">
              <td style="padding-left: 20px; font-size: 11px;">${holding.schemeName}</td>
              <td style="font-size: 11px;">${holding.folio}</td>
              <td style="text-align: right; font-size: 11px;">₹${formatFullNumber(holding.invested)}</td>
              <td style="text-align: right; font-size: 11px;">₹${formatFullNumber(holding.currentValue)}</td>
              <td style="text-align: right; font-size: 11px; color: ${holding.gain >= 0 ? '#00C896' : '#E53935'};">${holding.gain >= 0 ? '+' : ''}₹${formatFullNumber(holding.gain)}</td>
              <td style="text-align: right; font-size: 11px; color: ${holding.gainPercent >= 0 ? '#00C896' : '#E53935'};">${holding.gainPercent >= 0 ? '+' : ''}${holding.gainPercent.toFixed(2)}%</td>
              <td style="text-align: right; font-size: 11px;">${holding.xirr ? holding.xirr.toFixed(2) + '%' : '-'}</td>
            </tr>
          `;
        });
      });

      const totalNet = totalInvested - totalWithdrawn;
      const totalGain = totalCurrentValue - totalNet;
      const totalGainPercent = totalNet > 0 ? (totalGain / totalNet) * 100 : 0;

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; font-size: 12px; }
            .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #0A4D68; padding-bottom: 15px; }
            .logo { font-size: 22px; font-weight: bold; color: #0A4D68; margin-bottom: 5px; }
            .contact { font-size: 11px; color: #666; }
            .report-title { text-align: center; font-size: 18px; font-weight: bold; color: #333; margin: 20px 0 5px 0; }
            .report-date { text-align: center; font-size: 12px; color: #666; margin-bottom: 20px; }
            .summary-section { background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
            .summary-title { font-size: 14px; font-weight: bold; color: #0A4D68; margin-bottom: 10px; }
            .summary-grid { display: flex; justify-content: space-between; flex-wrap: wrap; }
            .summary-item { flex: 1; min-width: 120px; text-align: center; padding: 10px; }
            .summary-label { font-size: 10px; color: #666; margin-bottom: 3px; }
            .summary-value { font-size: 14px; font-weight: bold; color: #333; }
            .xirr-badge { background: #0A4D68; color: white; padding: 8px 15px; border-radius: 20px; display: inline-block; margin: 10px auto; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { background: #0A4D68; color: white; padding: 10px 8px; text-align: left; font-size: 11px; }
            td { padding: 8px; border-bottom: 1px solid #eee; }
            .asset-header { background: #e8f4f8; }
            .holding-row td { background: #fff; }
            .totals-row { background: #0A4D68; color: white; font-weight: bold; }
            .totals-row td { border-bottom: none; }
            .disclaimer { margin-top: 30px; padding: 15px; background: #fff9e6; border: 1px solid #ffd54f; border-radius: 8px; font-size: 10px; color: #666; line-height: 1.5; }
            .disclaimer-title { font-weight: bold; color: #333; margin-bottom: 5px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="contact">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          
          <div class="report-title">Assetwise Performance Report</div>
          <div class="report-date">(As on date: ${dateStr})</div>
          
          <div class="summary-section">
            <div class="summary-title">Investment Summary</div>
            <div style="text-align: center; margin-bottom: 10px;">
              <span class="xirr-badge">Overall XIRR: ${overallXirr}</span>
            </div>
            <div class="summary-grid">
              <div class="summary-item">
                <div class="summary-label">Net Investment</div>
                <div class="summary-value">₹${formatFullNumber(totalNet)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Current Value</div>
                <div class="summary-value">₹${formatFullNumber(totalCurrentValue)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Total Gain/Loss</div>
                <div class="summary-value" style="color: ${totalGain >= 0 ? '#00C896' : '#E53935'};">${totalGain >= 0 ? '+' : ''}₹${formatFullNumber(totalGain)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Absolute Return</div>
                <div class="summary-value" style="color: ${totalGainPercent >= 0 ? '#00C896' : '#E53935'};">${totalGainPercent >= 0 ? '+' : ''}${totalGainPercent.toFixed(2)}%</div>
              </div>
            </div>
          </div>
          
          <table>
            <tr>
              <th>Scheme Name</th>
              <th>Folio</th>
              <th style="text-align: right;">Invested</th>
              <th style="text-align: right;">Current Value</th>
              <th style="text-align: right;">Gain/Loss</th>
              <th style="text-align: right;">Abs Return</th>
              <th style="text-align: right;">XIRR</th>
            </tr>
            ${assetRowsHtml}
            <tr class="totals-row">
              <td colspan="2"><strong>TOTAL</strong></td>
              <td style="text-align: right;"><strong>₹${formatFullNumber(totalNet)}</strong></td>
              <td style="text-align: right;"><strong>₹${formatFullNumber(totalCurrentValue)}</strong></td>
              <td style="text-align: right;"><strong>${totalGain >= 0 ? '+' : ''}₹${formatFullNumber(totalGain)}</strong></td>
              <td style="text-align: right;"><strong>${totalGainPercent >= 0 ? '+' : ''}${totalGainPercent.toFixed(2)}%</strong></td>
              <td style="text-align: right;"><strong>${overallXirr}</strong></td>
            </tr>
          </table>
          
          <div class="disclaimer">
            <div class="disclaimer-title">Disclaimer:</div>
            Mutual Fund investments are subject to market risks, read all scheme related documents carefully at: https://www.sebi.gov.in/filings/mutual-funds.html The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. The Mutual Fund is not guaranteeing or assuring any dividend under any of the schemes and the same is subject to the availability and adequacy of distributable surplus.
          </div>
        </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = `Assetwise_Performance_${dateStr.replace(/\//g, '-')}.pdf`;
        link.click();
      } else {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  }, [assetBreakdown, assetXirr, overallXirr, totalInvested, totalWithdrawn, totalCurrentValue]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={generatePDF} style={{ padding: 8, marginRight: -4 }}>
          <Feather name="download" size={22} color="#0A4D68" />
        </Pressable>
      ),
    });
  }, [navigation, generatePDF]);

  if (xirrLoading) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading performance data...</Text>
      </View>
    );
  }

  if (xirrError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <Text style={[styles.errorText, { color: theme.danger }]}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  const totalWithdrawals = (portfolioData?.summary?.totalRedemption || 0) + (portfolioData?.summary?.totalDivp || 0);
  const totalNetInvestment = portfolioData?.summary?.investedNet ?? (totalInvested - totalWithdrawals);
  const totalGain = totalCurrentValue - totalInvested;
  const totalGainPercent = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      {/* Client Name */}
      <View style={{ paddingTop: Spacing.md, paddingHorizontal: Spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing.md, borderRadius: 8, borderWidth: 1, gap: Spacing.sm, backgroundColor: theme.cardBackground, borderColor: theme.border }}>
          <Feather name="user" size={18} color="#0A4D68" />
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            {selectedMemberName || user?.invname || "Client"}
          </Text>
        </View>
      </View>

      {/* Sticky Hero Card with Overall XIRR */}
      <View style={{ paddingTop: Spacing.md, paddingHorizontal: Spacing.md }}>
        <LinearGradient
          colors={[theme.primary, '#0D6E8A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroContent}>
            <View style={styles.heroIconContainer}>
              <Feather name="trending-up" size={28} color="#fff" />
            </View>
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroLabel}>Overall Portfolio XIRR</Text>
              <Text style={styles.heroValue}>{overallXirr}</Text>
              <Text style={styles.heroSubtext}>Annualized Returns</Text>
            </View>
          </View>
          {!portfolioLoading && totalCurrentValue > 0 ? (
            <View style={styles.heroStats}>
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatLabel}>Current Value</Text>
                <Text style={styles.heroStatValue}>{formatIndianNumber(totalCurrentValue)}</Text>
              </View>
              <View style={styles.heroStatDivider} />
              <View style={styles.heroStatItem}>
                <Text style={styles.heroStatLabel}>Total Gain</Text>
                <Text style={[styles.heroStatValue, { color: totalGain >= 0 ? '#A7F3D0' : '#FCA5A5' }]}>
                  {totalGain >= 0 ? '+' : ''}{formatIndianNumber(totalGain)}
                </Text>
                <Text style={[styles.heroStatSubValue, { color: totalGain >= 0 ? '#A7F3D0' : '#FCA5A5' }]}>
                  (Abs : {totalGainPercent >= 0 ? '+' : ''}{totalGainPercent.toFixed(2)}%)
                </Text>
              </View>
            </View>
          ) : null}
        </LinearGradient>
      </View>

      {/* Scrollable Content */}
      <ScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.md,
          paddingBottom: insets.bottom + 120,
          paddingHorizontal: Spacing.md,
        }}
      >
      {/* Portfolio Summary (Loads with Portfolio Data) */}
      {portfolioLoading ? (
        <View style={styles.detailsLoading}>
          <ActivityIndicator size="small" color={theme.primary} />
          <Text style={[styles.detailsLoadingText, { color: theme.textSecondary }]}>Loading portfolio details...</Text>
        </View>
      ) : totalCurrentValue > 0 ? (
        <>
          {/* Summary Stats */}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Investment Summary</Text>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: '#E8F5E9' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#C8E6C9' }]}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: theme.success }}>₹</Text>
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Current Value</Text>
              <Text style={[styles.statValue, { color: theme.success }]}>
                {formatIndianNumber(totalCurrentValue)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#E3F2FD' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#BBDEFB' }]}>
                <Feather name="arrow-up-circle" size={18} color="#1976D2" />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Current Cost</Text>
              <Text style={[styles.statValue, { color: '#1976D2' }]}>
                {formatIndianNumber(totalInvested)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#FFF3E0' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#FFE0B2' }]}>
                <Feather name="arrow-down-circle" size={18} color="#E65100" />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Withdrawals</Text>
              <Text style={[styles.statValue, { color: '#E65100' }]}>
                {formatIndianNumber(totalWithdrawals)}
              </Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#E0F7FA' }]}>
              <View style={[styles.statIcon, { backgroundColor: '#B2EBF2' }]}>
                <Feather name="target" size={18} color={theme.primary} />
              </View>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Net Investment</Text>
              <Text style={[styles.statValue, { color: theme.primary }]}>
                {formatIndianNumber(totalNetInvestment)}
              </Text>
            </View>
          </View>

          {/* Detailed Breakdown */}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Detailed Breakdown</Text>
          {Object.entries(assetBreakdown)
            .sort((a, b) => b[1].currentValue - a[1].currentValue)
            .map(([assetType, data]) => {
              const isExpanded = expandedAssets.has(assetType);
              const allocation = totalCurrentValue > 0 
                ? ((data.currentValue / totalCurrentValue) * 100).toFixed(1) 
                : "0.0";
              const xirr = assetXirr[assetType] || "0%";
              const assetColor = getAssetColor(assetType);
              const isPositive = parseFloat(xirr) >= 0;
              const assetNet = data.invested - data.withdrawn;
              const assetGain = data.currentValue - assetNet;
              const assetGainPercent = assetNet > 0 ? (assetGain / assetNet) * 100 : 0;

              return (
                <View key={assetType} style={[styles.breakdownCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <Pressable
                    style={styles.breakdownHeader}
                    onPress={() => toggleExpand(assetType)}
                  >
                    <View style={styles.breakdownLeft}>
                      <View style={[styles.assetDot, { backgroundColor: assetColor }]} />
                      <View style={styles.breakdownTitleContainer}>
                        <Text style={[styles.breakdownAssetName, { color: theme.text }]}>{assetType}</Text>
                        <Text style={[styles.breakdownAllocation, { color: theme.textSecondary }]}>
                          {allocation}% of portfolio • {data.holdings.length} scheme{data.holdings.length !== 1 ? 's' : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.breakdownRight}>
                      <View style={styles.breakdownRightValues}>
                        <Text style={[styles.breakdownCurrentValue, { color: theme.text }]}>
                          {formatIndianNumber(data.currentValue)}
                        </Text>
                        <View style={[styles.xirrBadge, { backgroundColor: isPositive ? '#D1FAE5' : '#FEE2E2' }]}>
                          <Feather
                            name={isPositive ? "trending-up" : "trending-down"}
                            size={10}
                            color={isPositive ? theme.success : theme.danger}
                          />
                          <Text
                            style={[
                              styles.xirrBadgeText,
                              { color: isPositive ? theme.success : theme.danger },
                            ]}
                          >
                            {xirr.replace('~', '')} XIRR
                          </Text>
                        </View>
                      </View>
                      <Feather
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={theme.textSecondary}
                      />
                    </View>
                  </Pressable>

                  <View style={[styles.breakdownStats, { backgroundColor: theme.backgroundSecondary, borderTopColor: theme.border }]}>
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Invested</Text>
                      <Text style={[styles.breakdownStatValue, { color: theme.text }]}>
                        {formatIndianNumber(data.invested)}
                      </Text>
                    </View>
                    <View style={[styles.breakdownStatDivider, { backgroundColor: theme.border }]} />
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Net</Text>
                      <Text style={[styles.breakdownStatValue, { color: theme.text }]}>
                        {formatIndianNumber(assetNet)}
                      </Text>
                    </View>
                    <View style={[styles.breakdownStatDivider, { backgroundColor: theme.border }]} />
                    <View style={styles.breakdownStatItem}>
                      <Text style={[styles.breakdownStatLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                      <Text style={[styles.breakdownStatValue, { fontWeight: "700", color: assetGain >= 0 ? theme.success : theme.danger }]}>
                        {assetGain >= 0 ? '+' : ''}{formatIndianNumber(assetGain)}
                      </Text>
                    </View>
                  </View>

                  {isExpanded && data.holdings.length > 0 ? (
                    <View style={[styles.holdingsContainer, { borderTopColor: theme.border }]}>
                      <View style={[styles.holdingsHeader, { backgroundColor: theme.backgroundTertiary }]}>
                        <Text style={[styles.holdingsHeaderText, { color: theme.textSecondary }]}>Scheme Holdings</Text>
                      </View>
                      {data.holdings
                        .sort((a, b) => b.currentValue - a.currentValue)
                        .map((holding, idx) => (
                        <View
                          key={`${holding.folio}-${idx}`}
                          style={[
                            styles.holdingRow,
                            { backgroundColor: idx % 2 === 0 ? theme.cardBackground : theme.backgroundSecondary },
                            idx < data.holdings.length - 1 && [styles.holdingRowBorder, { borderBottomColor: theme.border }],
                          ]}
                        >
                          <View style={styles.holdingSchemeHeader}>
                            <Pressable 
                              onPress={() => {
                                if (holding.schmid) {
                                  navigation.navigate('SchemeDetails' as never, { schmId: holding.schmid } as never);
                                }
                              }}
                            >
                              <Text style={[styles.holdingSchemeName, { color: holding.schmid ? theme.primary : theme.text }]} numberOfLines={2}>
                                {holding.schemeName}
                              </Text>
                            </Pressable>
                            <View style={styles.folioFlagsRow}>
                              <Pressable
                                onPress={() => {
                                  navigation.navigate('SOADetails' as never, { 
                                    folio: holding.folio, 
                                    schemeName: holding.schemeName,
                                    costValue: String(holding.invested),
                                    currentValue: String(holding.currentValue)
                                  } as never);
                                }}
                              >
                                <Text style={[styles.holdingFolio, { color: theme.primary, textDecorationLine: 'underline' }]}>
                                  Folio: {holding.folio}
                                </Text>
                              </Pressable>
                              {(holding.sip || holding.stp || holding.swp) ? (
                                <Text style={[styles.flagsText, { color: theme.success }]}>
                                  ({[holding.sip && 'SIP', holding.stp && 'STP', holding.swp && 'SWP'].filter(Boolean).join(', ')})
                                </Text>
                              ) : null}
                            </View>
                          </View>
                          <View style={styles.holdingMetrics}>
                            <View style={styles.holdingMetricRow}>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Current Value</Text>
                                <Text style={[styles.holdingMetricValue, { color: theme.text, fontWeight: "600" }]}>
                                  {formatCurrency(holding.currentValue)}
                                </Text>
                              </View>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Net Investment</Text>
                                <Text style={[styles.holdingMetricValue, { color: theme.text }]}>
                                  {formatCurrency(holding.net)}
                                </Text>
                              </View>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                                <Text style={[styles.holdingMetricValue, { color: holding.gain >= 0 ? theme.success : theme.danger, fontWeight: "600" }]}>
                                  {holding.gain >= 0 ? '+' : ''}{formatCurrency(holding.gain)}
                                </Text>
                              </View>
                            </View>
                            <View style={styles.holdingMetricRow}>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Invested</Text>
                                <Text style={[styles.holdingMetricValue, { color: theme.text }]}>
                                  {formatCurrency(holding.invested)}
                                </Text>
                              </View>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Withdrawn</Text>
                                <Text style={[styles.holdingMetricValue, { color: theme.text }]}>
                                  {formatCurrency(holding.withdrawn)}
                                </Text>
                              </View>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>Abs Returns</Text>
                                <Text style={[styles.holdingMetricValue, { color: holding.gainPercent >= 0 ? theme.success : theme.danger }]}>
                                  {holding.gainPercent >= 0 ? '+' : ''}{holding.gainPercent.toFixed(2)}%
                                </Text>
                              </View>
                            </View>
                            <View style={styles.holdingMetricRow}>
                              <View style={styles.holdingMetricItem}>
                                <Text style={[styles.holdingMetricLabel, { color: theme.textSecondary }]}>XIRR Since Inception</Text>
                                <Text style={[styles.holdingMetricValue, { color: (holding.xirr || 0) >= 0 ? theme.success : theme.danger }]}>
                                  {(holding.xirr || 0) >= 0 ? '+' : ''}{(holding.xirr || 0).toFixed(2)}%
                                </Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
        </>
      ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 14,
    textAlign: "center",
  },
  heroCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  heroTextContainer: {
    flex: 1,
  },
  heroLabel: {
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    marginBottom: 2,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: "700",
    color: "#fff",
  },
  heroSubtext: {
    fontSize: 12,
    color: "rgba(255,255,255,0.7)",
    marginTop: 2,
  },
  heroStats: {
    flexDirection: "row",
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.2)",
  },
  heroStatItem: {
    flex: 1,
  },
  heroStatLabel: {
    fontSize: 13,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
  heroStatSubValue: {
    fontSize: 13,
    fontWeight: "500",
    color: "#fff",
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginHorizontal: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
    marginTop: Spacing.sm,
  },
  assetCardsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  assetXirrCard: {
    width: "48%",
    marginHorizontal: "1%",
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
    borderWidth: 1,
    position: "relative",
  },
  assetColorBar: {
    height: 4,
  },
  assetXirrContent: {
    padding: Spacing.md,
  },
  assetXirrName: {
    fontSize: 13,
    marginBottom: 4,
  },
  assetXirrRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  assetXirrValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  assetCurrentValue: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: 4,
  },
  cardLoader: {
    marginTop: 4,
  },
  detailsLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
  },
  detailsLoadingText: {
    fontSize: 13,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  statCard: {
    width: "48%",
    marginHorizontal: "1%",
    marginBottom: Spacing.sm,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
  },
  statIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  statLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  breakdownCard: {
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  breakdownHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
  },
  breakdownLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  assetDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.sm,
  },
  breakdownTitleContainer: {
    flex: 1,
  },
  breakdownAssetName: {
    fontSize: 15,
    fontWeight: "600",
  },
  breakdownAllocation: {
    fontSize: 13,
    marginTop: 2,
  },
  breakdownRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  breakdownRightValues: {
    alignItems: "flex-end",
  },
  breakdownCurrentValue: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  xirrBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    gap: 2,
  },
  xirrBadgeText: {
    fontSize: 13,
    fontWeight: "600",
  },
  breakdownStats: {
    flexDirection: "row",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
  },
  breakdownStatItem: {
    flex: 1,
    alignItems: "center",
  },
  breakdownStatDivider: {
    width: 1,
    marginVertical: 2,
  },
  breakdownStatLabel: {
    fontSize: 12,
    marginBottom: 2,
  },
  breakdownStatValue: {
    fontSize: 14,
    fontWeight: "500",
  },
  holdingsContainer: {
    borderTopWidth: 1,
  },
  holdingsHeader: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  holdingsHeaderText: {
    fontSize: 13,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  holdingRow: {
    padding: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  holdingRowBorder: {
    borderBottomWidth: 1,
  },
  holdingSchemeHeader: {
    marginBottom: Spacing.md,
  },
  holdingSchemeName: {
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
  },
  holdingFolio: {
    fontSize: 12,
    marginTop: 2,
  },
  folioFlagsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  flagsText: {
    fontSize: 12,
    fontWeight: "600",
  },
  holdingMetrics: {
    gap: Spacing.sm,
  },
  holdingMetricRow: {
    flexDirection: "row",
    marginBottom: Spacing.xs,
  },
  holdingMetricItem: {
    flex: 1,
  },
  holdingMetricLabel: {
    fontSize: 12,
    marginBottom: 1,
  },
  holdingMetricValue: {
    fontSize: 14,
  },
});

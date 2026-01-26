import React, { useState, useLayoutEffect, useCallback, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Platform,
  Animated,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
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

interface FolioProgress {
  total: number;
  completed: number;
  current: string;
  completedList: string[];
}

interface RedeemedScheme {
  schemeName: string;
  folio: string;
  units: number;
  costValue: number;
  currentValue: number;
  redeemedValue: number;
  profitLoss: number;
  absoluteReturn: number;
  xirr: number;
  latestNav: number;
  latestNavDate: string;
  currentValueIfHeld: number;
  opportunityLoss: number;
  days: number;
  opportunityReturnType: string;
  opportunityReturnValue: number;
  assetType: string;
}

interface RedemptionsResponse {
  success: boolean;
  totalRedeemedValue: number;
  totalCurrentValue: number;
  totalCostValue: number;
  totalProfitLoss: number;
  overallAbsoluteReturn: number;
  totalOpportunityLoss: number;
  totalCurrentValueIfHeld: number;
  weightedAvgDays: number;
  schemeCount: number;
  redemptions: RedeemedScheme[];
}

const formatCurrency = (num: number): string => {
  if (num === 0) return "0.00";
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

const formatFullCurrency = (num: number): string => {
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

export default function WhatIRedeemedScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const [expandedSchemes, setExpandedSchemes] = useState<Set<string>>(new Set());
  const navigation = useNavigation();
  
  // Streaming state
  const [data, setData] = useState<RedemptionsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Loading transactions...");
  const [folioProgress, setFolioProgress] = useState<FolioProgress>({
    total: 0,
    completed: 0,
    current: "",
    completedList: [],
  });
  
  const progressAnim = useRef(new Animated.Value(0)).current;
  const spinAnim = useRef(new Animated.Value(0)).current;

  // Spinning animation
  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 1500,
        useNativeDriver: true,
      })
    );
    spin.start();
    return () => spin.stop();
  }, []);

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

  // Polling-based fetch with progress
  useEffect(() => {
    if (!user?.usr || !user?.pwd) return;

    let isCancelled = false;
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    const startFetch = async () => {
      setIsLoading(true);
      setIsError(false);
      setData(null);
      setStatusMessage("Loading transactions...");
      setFolioProgress({ total: 0, completed: 0, current: "", completedList: [] });
      progressAnim.setValue(0);

      try {
        const baseUrl = getApiUrl();
        
        // Start the processing
        const startUrl = new URL("/api/redemptions-start", baseUrl);
        const params = buildQueryParams();
        
        const startResponse = await fetch(startUrl.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });

        if (!startResponse.ok) throw new Error("Failed to start");
        const { sessionId } = await startResponse.json();

        // Poll for progress
        const pollProgress = async () => {
          if (isCancelled) return;
          
          try {
            const progressUrl = new URL("/api/redemptions-progress", baseUrl);
            progressUrl.searchParams.set("sessionId", sessionId);
            
            const progressResponse = await fetch(progressUrl.toString());
            const progress = await progressResponse.json();

            if (isCancelled) return;

            if (progress.status === "not_found") {
              // Session expired, stop polling
              if (pollInterval) clearInterval(pollInterval);
              return;
            }

            if (progress.message) {
              setStatusMessage(progress.message);
            }

            if (progress.total > 0) {
              setFolioProgress({
                total: progress.total,
                completed: progress.completed,
                current: progress.current,
                completedList: progress.completedList || [],
              });

              const progressPct = progress.total > 0 ? progress.completed / progress.total : 0;
              Animated.timing(progressAnim, {
                toValue: progressPct,
                duration: 200,
                useNativeDriver: false,
              }).start();
            }

            if (progress.status === "complete") {
              if (pollInterval) clearInterval(pollInterval);
              setData(progress.data);
              setIsLoading(false);
            } else if (progress.status === "error") {
              if (pollInterval) clearInterval(pollInterval);
              setIsError(true);
              setStatusMessage(progress.message || "Failed to load data");
              setIsLoading(false);
            }
          } catch (e) {
            console.error("Poll error:", e);
          }
        };

        // Start polling every 500ms
        pollInterval = setInterval(pollProgress, 500);
        pollProgress(); // Initial poll
      } catch (error) {
        console.error("Start error:", error);
        setIsError(true);
        setStatusMessage("Failed to load data");
        setIsLoading(false);
      }
    };

    startFetch();

    return () => {
      isCancelled = true;
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [user?.usr, user?.pwd, selectedMemberId, groupId]);

  const toggleExpand = (schemeKey: string) => {
    setExpandedSchemes((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(schemeKey)) {
        newSet.delete(schemeKey);
      } else {
        newSet.add(schemeKey);
      }
      return newSet;
    });
  };

  // Spinning loader component
  const renderProgressLoader = () => {
    const spin = spinAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ["0deg", "360deg"],
    });

    const progressWidth = progressAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ["0%", "100%"],
    });

    return (
      <View style={styles.progressContainer}>
        {/* Spinning loader */}
        <View style={styles.spinnerWrapper}>
          <Animated.View style={[styles.spinnerOuter, { transform: [{ rotate: spin }] }]}>
            <View style={styles.spinnerArc} />
          </Animated.View>
        </View>
        
        <Text style={styles.loadingText}>{statusMessage}</Text>

        {folioProgress.total > 0 && (
          <>
            {/* Progress bar */}
            <View style={styles.progressBarSection}>
              <View style={styles.progressLabelRow}>
                <Text style={styles.progressLabel}>Processing folios</Text>
                <Text style={styles.progressCount}>
                  {folioProgress.completed} / {folioProgress.total}
                </Text>
              </View>
              <View style={styles.progressBarBg}>
                <Animated.View 
                  style={[
                    styles.progressBarFill, 
                    { width: progressWidth }
                  ]} 
                />
              </View>
            </View>

            {/* Current folio */}
            {folioProgress.current ? (
              <View style={styles.currentFolioBox}>
                <Text style={styles.currentFolioLabel}>Current Folio:</Text>
                <Text style={styles.currentFolioNumber}>{folioProgress.current}</Text>
              </View>
            ) : null}

            {/* Completed list */}
            {folioProgress.completedList.length > 0 ? (
              <View style={styles.completedBox}>
                <Text style={styles.completedLabel}>
                  Completed ({folioProgress.completed}):
                </Text>
                {folioProgress.completedList.map((folio, idx) => (
                  <View key={idx} style={styles.completedItem}>
                    <Feather name="check" size={14} color={Colors.light.success} />
                    <Text style={styles.completedFolioText}>{folio}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </View>
    );
  };

  const generatePDF = useCallback(async () => {
    if (!data) return;
    
    try {
      const now = new Date();
      const dateStr = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;

      let tableRowsHtml = '';
      data.redemptions.forEach((scheme) => {
        const plColor = scheme.profitLoss >= 0 ? '#00C896' : '#E53935';
        const oppColor = scheme.opportunityLoss >= 0 ? '#00C896' : '#E53935';
        tableRowsHtml += `
          <tr>
            <td style="font-size: 9px; padding: 6px 4px;">${scheme.schemeName}</td>
            <td style="font-size: 9px; padding: 6px 4px;">${scheme.folio}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px;">${scheme.units.toFixed(3)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px;">₹${formatFullCurrency(scheme.costValue)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px;">₹${formatFullCurrency(scheme.redeemedValue)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: ${plColor};">${scheme.profitLoss >= 0 ? '+' : ''}₹${formatFullCurrency(scheme.profitLoss)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: ${plColor};">${scheme.xirr >= 0 ? '+' : ''}${scheme.xirr.toFixed(2)}%</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px;">${scheme.latestNav.toFixed(4)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px;">₹${formatFullCurrency(scheme.currentValueIfHeld)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: ${oppColor};">${scheme.opportunityLoss >= 0 ? '+' : ''}₹${formatFullCurrency(scheme.opportunityLoss)}</td>
            <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: ${oppColor};">${scheme.opportunityReturnValue >= 0 ? '+' : ''}${scheme.opportunityReturnValue.toFixed(2)}% (${scheme.opportunityReturnType})</td>
          </tr>
        `;
      });

      const plColor = data.totalProfitLoss >= 0 ? '#00C896' : '#E53935';
      const oppColor = data.totalOpportunityLoss >= 0 ? '#00C896' : '#E53935';

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; padding: 15px; font-size: 11px; }
            .header { text-align: center; margin-bottom: 15px; border-bottom: 2px solid #0A4D68; padding-bottom: 12px; }
            .logo { font-size: 20px; font-weight: bold; color: #0A4D68; margin-bottom: 4px; }
            .contact { font-size: 10px; color: #666; }
            .report-title { text-align: center; font-size: 16px; font-weight: bold; color: #333; margin: 15px 0 4px 0; }
            .report-date { text-align: center; font-size: 11px; color: #666; margin-bottom: 15px; }
            .summary-section { background: linear-gradient(135deg, #E67E22, #D35400); padding: 15px; border-radius: 8px; margin-bottom: 15px; color: white; }
            .summary-title { font-size: 12px; opacity: 0.9; margin-bottom: 4px; }
            .summary-value { font-size: 22px; font-weight: bold; margin-bottom: 10px; }
            .summary-grid { display: flex; flex-wrap: wrap; gap: 10px; }
            .summary-item { flex: 1; min-width: 80px; background: rgba(255,255,255,0.15); padding: 8px; border-radius: 6px; text-align: center; }
            .summary-label { font-size: 8px; opacity: 0.8; margin-bottom: 2px; }
            .summary-val { font-size: 11px; font-weight: 600; }
            .remarks { background: #e3f2fd; padding: 10px; border-radius: 6px; margin-bottom: 12px; border-left: 3px solid #2196F3; font-size: 9px; }
            .remarks-title { font-weight: bold; color: #1976D2; margin-bottom: 5px; }
            table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 9px; }
            th { background: #E67E22; color: white; padding: 6px 4px; text-align: left; font-size: 8px; }
            td { border-bottom: 1px solid #eee; }
            .disclaimer { margin-top: 20px; padding: 10px; background: #fff9e6; border: 1px solid #ffd54f; border-radius: 6px; font-size: 9px; color: #666; line-height: 1.4; }
            .disclaimer-title { font-weight: bold; color: #333; margin-bottom: 4px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="contact">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          
          <div class="report-title">What I Redeemed? Report</div>
          <div class="report-date">(As on date: ${dateStr})</div>
          
          <div class="summary-section">
            <div class="summary-title">Total Redeemed Value</div>
            <div class="summary-value">₹${formatFullCurrency(data.totalRedeemedValue)}</div>
            <div class="summary-grid">
              <div class="summary-item">
                <div class="summary-label">Net Cost Value</div>
                <div class="summary-val">₹${formatFullCurrency(data.totalRedeemedValue)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Curr Value If Held</div>
                <div class="summary-val">₹${formatFullCurrency(data.totalCurrentValueIfHeld || 0)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Wtd Avg Days</div>
                <div class="summary-val">${data.weightedAvgDays || 0}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Opp. ${(data.totalOpportunityLoss || 0) >= 0 ? 'Gain' : 'Loss'}</div>
                <div class="summary-val" style="color: ${(data.totalOpportunityLoss || 0) >= 0 ? '#A7F3D0' : '#FCA5A5'};">${(data.totalOpportunityLoss || 0) >= 0 ? '+' : ''}₹${formatFullCurrency(data.totalOpportunityLoss || 0)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Schemes</div>
                <div class="summary-val">${data.schemeCount}</div>
              </div>
            </div>
          </div>

          <table>
            <tr>
              <th>Scheme Name</th>
              <th>Folio</th>
              <th style="text-align: right;">Units</th>
              <th style="text-align: right;">Cost Value</th>
              <th style="text-align: right;">Redeemed</th>
              <th style="text-align: right;">P/L</th>
              <th style="text-align: right;">XIRR When Redeemed</th>
              <th style="text-align: right;">Cur. NAV</th>
              <th style="text-align: right;">If Held</th>
              <th style="text-align: right;">Opp.</th>
              <th style="text-align: right;">Opp. Ret.</th>
            </tr>
            ${tableRowsHtml}
          </table>
          
          <div class="disclaimer">
            <div class="disclaimer-title">Disclaimer:</div>
            Mutual Fund investments are subject to market risks, read all scheme related documents carefully at: https://www.sebi.gov.in/filings/mutual-funds.html The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes.
          </div>
        </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = `What_I_Redeemed_${dateStr.replace(/\//g, '-')}.pdf`;
        link.click();
      } else {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  }, [data]);

  // Group redemptions by asset type - must be before early returns for consistent hook ordering
  const groupedRedemptions = React.useMemo(() => {
    if (!data?.redemptions) return [];
    
    const groups: { [key: string]: { schemes: typeof data.redemptions; totalValue: number; totalPL: number } } = {};
    
    data.redemptions.forEach((scheme) => {
      const assetType = scheme.assetType || 'Other';
      if (!groups[assetType]) {
        groups[assetType] = { schemes: [], totalValue: 0, totalPL: 0 };
      }
      groups[assetType].schemes.push(scheme);
      groups[assetType].totalValue += scheme.redeemedValue;
      groups[assetType].totalPL += scheme.profitLoss;
    });
    
    // Sort by total value descending
    return Object.entries(groups)
      .sort((a, b) => b[1].totalValue - a[1].totalValue)
      .map(([assetType, groupData]) => ({
        assetType,
        schemes: groupData.schemes,
        totalValue: groupData.totalValue,
        totalPL: groupData.totalPL,
        schemeCount: groupData.schemes.length,
      }));
  }, [data?.redemptions]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={generatePDF} style={{ padding: 8, marginRight: -4 }}>
          <Feather name="download" size={22} color="#0A4D68" />
        </Pressable>
      ),
    });
  }, [navigation, generatePDF]);

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        {renderProgressLoader()}
      </View>
    );
  }

  if (isError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <Text style={[styles.errorText, { color: theme.danger }]}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  const isOpportunityGain = (data?.totalOpportunityLoss || 0) >= 0;
  const isProfitPositive = (data?.totalProfitLoss || 0) >= 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      {/* Sticky Hero Card */}
      <View style={{ paddingTop: headerHeight + Spacing.md, paddingHorizontal: Spacing.md }}>
        <LinearGradient
          colors={['#E67E22', '#D35400']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroContent}>
            <View style={styles.heroIconContainer}>
              <Feather name="arrow-down-circle" size={28} color="#fff" />
            </View>
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroLabel}>Total Redeemed Value</Text>
              <Text style={styles.heroValue}>{formatCurrency(data?.totalRedeemedValue || 0)}</Text>
              <Text style={styles.heroSubtext}>{data?.schemeCount || 0} Schemes</Text>
            </View>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Net Cost Value</Text>
              <Text style={styles.heroStatValue}>{formatCurrency(data?.totalRedeemedValue || 0)}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Curr Value If Held</Text>
              <Text style={styles.heroStatValue}>{formatCurrency(data?.totalCurrentValueIfHeld || 0)}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Wtd Avg Days</Text>
              <Text style={styles.heroStatValue}>{data?.weightedAvgDays || 0}</Text>
            </View>
          </View>
          {/* Opportunity Section */}
          <View style={styles.opportunityBanner}>
            <Text style={styles.opportunityLabel}>Opportunity {isOpportunityGain ? 'Gain' : 'Loss'} (if not redeemed)</Text>
            <Text style={[styles.opportunityValue, { color: isOpportunityGain ? '#A7F3D0' : '#FCA5A5' }]}>
              {isOpportunityGain ? '+' : ''}{formatCurrency(data?.totalOpportunityLoss || 0)}
            </Text>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        {/* Scheme List */}
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Redeemed Holdings</Text>
          
          {groupedRedemptions.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Feather name="inbox" size={40} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redeemed holdings found</Text>
            </View>
          ) : (
            groupedRedemptions.map((group) => (
              <View key={group.assetType} style={styles.assetGroupContainer}>
                {/* Asset Type Header */}
                <View style={[styles.assetTypeHeader, { backgroundColor: '#0A4D68' }]}>
                  <View style={styles.assetTypeInfo}>
                    <Text style={styles.assetTypeName}>{group.assetType}</Text>
                    <Text style={styles.assetTypeCount}>{group.schemeCount} Schemes</Text>
                  </View>
                  <View style={styles.assetTypeTotals}>
                    <Text style={styles.assetTypeTotalValue}>{formatCurrency(group.totalValue)}</Text>
                    <Text style={[styles.assetTypePL, { color: group.totalPL >= 0 ? '#A7F3D0' : '#FCA5A5' }]}>
                      P/L: {group.totalPL >= 0 ? '+' : ''}{formatCurrency(group.totalPL)}
                    </Text>
                  </View>
                </View>
                
                {/* Schemes in this asset type */}
                {group.schemes.map((scheme, index) => {
                  const key = `${scheme.schemeName}__${scheme.folio}`;
                  const isExpanded = expandedSchemes.has(key);
                  const isPL = scheme.profitLoss >= 0;
                  const isOppGain = scheme.opportunityLoss >= 0;
                  
                  return (
                    <View
                      key={key + index}
                      style={[
                        styles.schemeCard,
                        { backgroundColor: theme.cardBackground, borderColor: theme.border },
                      ]}
                    >
                      <Pressable
                        onPress={() => toggleExpand(key)}
                        style={styles.schemeHeader}
                      >
                        <View style={styles.schemeInfo}>
                          <Text style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                            {scheme.schemeName}
                          </Text>
                          <Text style={[styles.folioText, { color: theme.textSecondary }]}>
                            Folio: {scheme.folio} | {scheme.units.toFixed(3)} units
                          </Text>
                        </View>
                        <View style={styles.schemeAmountContainer}>
                          <Text style={[styles.schemeAmount, { color: '#E67E22' }]}>
                            {formatCurrency(scheme.redeemedValue)}
                          </Text>
                          <Text style={[styles.xirrText, { color: isPL ? '#00C896' : '#E53935' }]}>
                            XIRR When Redeemed: {isPL ? '+' : ''}{scheme.xirr.toFixed(2)}%
                          </Text>
                          <Feather
                            name={isExpanded ? "chevron-up" : "chevron-down"}
                            size={20}
                            color={theme.textSecondary}
                          />
                        </View>
                      </Pressable>
                  
                  {isExpanded ? (
                    <View style={[styles.detailsContainer, { borderTopColor: theme.border }]}>
                      {/* Main Details */}
                      <View style={[styles.detailsGrid, { backgroundColor: theme.backgroundRoot }]}>
                        <View style={styles.detailItem}>
                          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Cost Value</Text>
                          <Text style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(scheme.costValue)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Redeemed Value</Text>
                          <Text style={[styles.detailValue, { color: '#E67E22' }]}>{formatCurrency(scheme.redeemedValue)}</Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Profit/Loss</Text>
                          <Text style={[styles.detailValue, { color: isPL ? '#00C896' : '#E53935' }]}>
                            {isPL ? '+' : ''}{formatCurrency(scheme.profitLoss)}
                          </Text>
                        </View>
                        <View style={styles.detailItem}>
                          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Abs Return</Text>
                          <Text style={[styles.detailValue, { color: isPL ? '#00C896' : '#E53935' }]}>
                            {isPL ? '+' : ''}{scheme.absoluteReturn.toFixed(2)}%
                          </Text>
                        </View>
                      </View>
                      
                      {/* Opportunity Section */}
                      <View style={[styles.opportunitySection, { backgroundColor: isOppGain ? '#E8F5E9' : '#FFEBEE' }]}>
                        <Text style={[styles.opportunitySectionTitle, { color: isOppGain ? '#2E7D32' : '#C62828' }]}>
                          Opportunity {isOppGain ? 'Gain' : 'Loss'} Analysis (After: {scheme.days} Days)
                        </Text>
                        <View style={styles.detailsGrid}>
                          <View style={styles.detailItem}>
                            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Current NAV</Text>
                            <Text style={[styles.detailValue, { color: theme.text }]}>{scheme.latestNav.toFixed(4)}</Text>
                          </View>
                          <View style={styles.detailItem}>
                            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>If Held Value</Text>
                            <Text style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(scheme.currentValueIfHeld)}</Text>
                          </View>
                          <View style={styles.detailItem}>
                            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Opp. {isOppGain ? 'Gain' : 'Loss'}</Text>
                            <Text style={[styles.detailValue, { color: isOppGain ? '#00C896' : '#E53935' }]}>
                              {isOppGain ? '+' : ''}{formatCurrency(scheme.opportunityLoss)}
                            </Text>
                          </View>
                          <View style={styles.detailItem}>
                            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{scheme.opportunityReturnType}</Text>
                            <Text style={[styles.detailValue, { color: isOppGain ? '#00C896' : '#E53935' }]}>
                              {scheme.opportunityReturnValue >= 0 ? '+' : ''}{scheme.opportunityReturnValue.toFixed(2)}%
                            </Text>
                          </View>
                        </View>
                      </View>
                    </View>
                    ) : null}
                  </View>
                  );
                })}
              </View>
            ))
          )}
        </View>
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
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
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
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    marginBottom: 4,
  },
  heroValue: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
  },
  heroSubtext: {
    fontSize: 11,
    color: "rgba(255,255,255,0.7)",
    marginTop: 2,
  },
  heroStats: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
  },
  heroStatItem: {
    flex: 1,
    alignItems: "center",
  },
  heroStatDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  heroStatLabel: {
    fontSize: 9,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
  },
  opportunityBanner: {
    marginTop: Spacing.sm,
    backgroundColor: "rgba(0,0,0,0.15)",
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  opportunityLabel: {
    fontSize: 11,
    color: "rgba(255,255,255,0.9)",
  },
  opportunityValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  scrollView: {
    flex: 1,
  },
  sectionContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  emptyCard: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  schemeCard: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
    overflow: "hidden",
  },
  schemeHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
  },
  schemeInfo: {
    flex: 1,
  },
  schemeName: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  folioText: {
    fontSize: 10,
    marginTop: 2,
  },
  schemeAmountContainer: {
    alignItems: "flex-end",
    marginLeft: Spacing.sm,
  },
  schemeAmount: {
    fontSize: 14,
    fontWeight: "600",
  },
  xirrText: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
  detailsContainer: {
    borderTopWidth: 1,
  },
  detailsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: Spacing.sm,
  },
  detailItem: {
    width: "50%",
    padding: Spacing.xs,
    alignItems: "center",
  },
  detailLabel: {
    fontSize: 9,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 12,
    fontWeight: "500",
  },
  opportunitySection: {
    margin: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  opportunitySectionTitle: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  assetGroupContainer: {
    marginBottom: Spacing.md,
  },
  assetTypeHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xs,
  },
  assetTypeInfo: {
    flex: 1,
  },
  assetTypeName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  assetTypeCount: {
    fontSize: 11,
    color: "rgba(255,255,255,0.8)",
    marginTop: 2,
  },
  assetTypeTotals: {
    alignItems: "flex-end",
  },
  assetTypeTotalValue: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
  assetTypePL: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
  progressContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["2xl"],
  },
  spinnerWrapper: {
    width: 80,
    height: 80,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 200, 50, 0.1)",
    borderRadius: 40,
    marginBottom: Spacing.lg,
  },
  spinnerOuter: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    borderColor: "rgba(255, 200, 50, 0.2)",
    borderTopColor: "#FFC832",
    borderRightColor: "#FFC832",
  },
  spinnerArc: {
    display: "none",
  },
  loadingText: {
    fontSize: 18,
    fontWeight: "600",
    color: "#FFC832",
    marginBottom: Spacing.xl,
  },
  progressBarSection: {
    width: "100%",
    marginBottom: Spacing.lg,
  },
  progressLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.xs,
  },
  progressLabel: {
    fontSize: 13,
    color: "#666",
  },
  progressCount: {
    fontSize: 13,
    fontWeight: "600",
    color: "#333",
  },
  progressBarBg: {
    height: 8,
    backgroundColor: "#E5E5E5",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBarFill: {
    height: "100%",
    backgroundColor: "#FFC832",
    borderRadius: 4,
  },
  currentFolioBox: {
    width: "100%",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  currentFolioLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 4,
  },
  currentFolioNumber: {
    fontSize: 16,
    fontWeight: "600",
    color: "#00C896",
  },
  completedBox: {
    width: "100%",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
  },
  completedLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: Spacing.sm,
  },
  completedItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 4,
  },
  completedFolioText: {
    fontSize: 14,
    color: "#00C896",
    marginLeft: 6,
  },
});

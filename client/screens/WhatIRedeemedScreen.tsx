import React, { useState, useLayoutEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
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
import { useRedemptions } from "@/contexts/RedemptionsContext";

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
  schemeId: string;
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
  const navigation = useNavigation();
  const [expandedSchemes, setExpandedSchemes] = useState<Set<string>>(new Set());
  
  // Use context for background loading
  const { data, isLoading, isError, statusMessage, folioProgress, progressAnim, refresh } = useRedemptions();
  
  // Spinning animation ref
  const spinAnim = React.useRef(new Animated.Value(0)).current;

  // Spinning animation - only run when loading
  React.useEffect(() => {
    if (isLoading) {
      const spin = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: false,
        })
      );
      spin.start();
      return () => spin.stop();
    } else {
      spinAnim.stopAnimation();
      spinAnim.setValue(0);
    }
  }, [spinAnim, isLoading]);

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

  // Spinning loader component - same as Aging Report
  const GOLDEN_COLOR = "#E5A525";
  const SUCCESS_COLOR = "#00C896";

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
      <View style={[styles.loaderContainer, { paddingTop: headerHeight + Spacing.xl }]}>
        <Animated.View style={[styles.spinnerContainer, { transform: [{ rotate: spin }] }]}>
          <View style={[styles.spinnerCircle, { borderColor: GOLDEN_COLOR, borderTopColor: "transparent" }]} />
        </Animated.View>
        <Text style={[styles.loadingText, { color: GOLDEN_COLOR }]}>
          {statusMessage}
        </Text>
        {folioProgress.total > 0 ? (
          <View style={styles.progressSection}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressLabel}>Processing folios</Text>
              <Text style={[styles.progressCount, { color: "#0A4D68" }]}>
                {folioProgress.completed} / {folioProgress.total}
              </Text>
            </View>
            <View style={styles.progressBarContainer}>
              <Animated.View style={[styles.progressBar, { width: progressWidth, backgroundColor: SUCCESS_COLOR }]} />
            </View>
            {folioProgress.completedList.length > 0 ? (
              <View style={styles.completedListSection}>
                <Text style={styles.completedListTitle}>Recently Loaded (last 5):</Text>
                <View style={styles.folioChipsContainer}>
                  {folioProgress.completedList.map((folio, idx) => (
                    <View key={idx} style={styles.folioChip}>
                      <Text style={styles.folioChipText}>{folio}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}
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
    
    // Sort by total value descending, but keep "Other" at the end
    return Object.entries(groups)
      .sort((a, b) => {
        if (a[0] === 'Other') return 1;
        if (b[0] === 'Other') return -1;
        return b[1].totalValue - a[1].totalValue;
      })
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
                          <Pressable 
                            onPress={() => {
                              if (scheme.schemeId) {
                                navigation.navigate('SchemeDetails' as never, { schmId: scheme.schemeId, schemeName: scheme.schemeName } as never);
                              }
                            }}
                          >
                            <Text style={[styles.schemeName, { color: scheme.schemeId ? theme.primary : theme.text }]} numberOfLines={2}>
                              {scheme.schemeName}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              navigation.navigate('SOADetails' as never, { 
                                folio: scheme.folio, 
                                schemeName: scheme.schemeName,
                                costValue: String(scheme.costValue),
                                currentValue: String(scheme.redeemedValue)
                              } as never);
                            }}
                          >
                            <Text style={[styles.folioText, { color: theme.primary }]}>
                              Folio: {scheme.folio}
                            </Text>
                          </Pressable>
                          <Text style={[styles.folioText, { color: theme.textSecondary }]}>
                            {scheme.units.toFixed(3)} units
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
    fontSize: 16,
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
    fontSize: 14,
    color: "rgba(255,255,255,0.8)",
    marginBottom: 4,
  },
  heroValue: {
    fontSize: 30,
    fontWeight: "700",
    color: "#fff",
  },
  heroSubtext: {
    fontSize: 13,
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
    fontSize: 11,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 14,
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
    fontSize: 13,
    color: "rgba(255,255,255,0.9)",
  },
  opportunityValue: {
    fontSize: 18,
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
    fontSize: 18,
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
    fontSize: 16,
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
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20,
  },
  folioText: {
    fontSize: 12,
    marginTop: 2,
  },
  schemeAmountContainer: {
    alignItems: "flex-end",
    marginLeft: Spacing.sm,
  },
  schemeAmount: {
    fontSize: 16,
    fontWeight: "600",
  },
  xirrText: {
    fontSize: 13,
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
    fontSize: 11,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: "500",
  },
  opportunitySection: {
    margin: Spacing.sm,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  opportunitySectionTitle: {
    fontSize: 13,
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
    fontSize: 16,
    fontWeight: "700",
    color: "#fff",
  },
  assetTypeCount: {
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
    marginTop: 2,
  },
  assetTypeTotals: {
    alignItems: "flex-end",
  },
  assetTypeTotalValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#fff",
  },
  assetTypePL: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: 2,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
    backgroundColor: "#F8FAFB",
  },
  spinnerContainer: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  spinnerCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 4,
    borderColor: "#0A4D68",
    borderTopColor: "transparent",
  },
  loadingText: {
    marginTop: Spacing.lg,
    fontSize: 18,
    fontWeight: "500",
  },
  progressSection: {
    width: "100%",
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.lg,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  progressLabel: {
    color: "#666",
    fontSize: 16,
  },
  progressCount: {
    color: "#0A4D68",
    fontWeight: "600",
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: "#e0e0e0",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    backgroundColor: "#00C896",
    borderRadius: 4,
  },
  completedListSection: {
    marginTop: Spacing.lg,
  },
  completedListTitle: {
    fontSize: 15,
    color: "#666",
    marginBottom: Spacing.sm,
  },
  folioChipsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  folioChip: {
    backgroundColor: "#F5F5F5",
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  folioChipText: {
    fontSize: 14,
    color: "#333",
    fontWeight: "500",
  },
});

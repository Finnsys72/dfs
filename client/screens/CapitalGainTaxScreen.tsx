import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Linking,
  Alert,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHeaderHeight } from '@react-navigation/elements';
import { useNavigation } from '@react-navigation/native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Spacing, BorderRadius } from '@/constants/theme';

const GOLDEN_COLOR = '#E5A525';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/contexts/AuthContext';
import { useFamily } from '@/contexts/FamilyContext';
import { getApiUrl } from '@/lib/query-client';

interface CapitalGainEntry {
  saleDate: string;
  purchaseDate: string;
  schemeName: string;
  schemeId: string;
  isin: string;
  folio: string;
  units: number;
  purchaseNav: number;
  saleNav: number;
  costValue: number;
  saleValue: number;
  gain: number;
  holdingDays: number;
  holdingPeriod: string;
  fundCategory: 'equity' | 'debt';
  gainType: 'STCG' | 'LTCG';
  taxRate: string;
  txnType: string;
  grandfathered: boolean;
  fmvNav: number | null;
  originalCostValue: number | null;
}

interface GainSummary {
  count: number;
  saleValue: number;
  costValue: number;
  gain: number;
  taxRate: string;
  exemption?: number;
  taxableGain?: number;
}

interface DividendEntry {
  date: string;
  schemeName: string;
  folio: string;
  amount: number;
}

interface CapitalGainsResponse {
  success: boolean;
  fy: string;
  investorName: string;
  entries: CapitalGainEntry[];
  summary: {
    equitySTCG: GainSummary;
    equityLTCG: GainSummary & { exemption: number; taxableGain: number };
    debtGains: GainSummary;
    totalGain: number;
    totalSaleValue: number;
    totalCostValue: number;
  };
  transactionCount: number;
  grandfatheredCount: number;
  dividendIncome?: DividendEntry[];
  totalDividendIncome?: number;
}

interface SchemeGroup {
  schemeName: string;
  schemeId: string;
  isin: string;
  folios: string[];
  totalUnits: number;
  totalCost: number;
  totalSale: number;
  totalGain: number;
  entries: CapitalGainEntry[];
  fundCategory: 'equity' | 'debt';
  taxCategory: 'ltcg125' | 'stcg20' | 'slab';
}

interface TaxCategoryGroup {
  title: string;
  subtitle: string;
  color: string;
  schemes: SchemeGroup[];
  totalGain: number;
}

const formatCurrency = (num: number): string => {
  if (num === 0) return "₹0";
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
    formatted = absNum.toFixed(0);
  }
  return isNegative ? `-₹${formatted}` : `₹${formatted}`;
};

const formatFullCurrency = (num: number): string => {
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  const formatted = absNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return isNegative ? `-₹${formatted}` : `₹${formatted}`;
};

const generateFYOptions = (): string[] => {
  const options: string[] = [];
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();
  const startFY = currentMonth >= 3 ? currentYear : currentYear - 1;
  
  for (let i = 0; i < 10; i++) {
    const fy = startFY - i;
    options.push(`${fy}-${(fy + 1).toString().slice(-2)}`);
  }
  return options;
};

export default function CapitalGainTaxScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { selectedMemberId, groupId, members, selectedMemberName } = useFamily();
  
  const [selectedFY, setSelectedFY] = useState<string>(() => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();
    const startFY = currentMonth >= 3 ? currentYear : currentYear - 1;
    return `${startFY}-${(startFY + 1).toString().slice(-2)}`;
  });
  const [showFYPicker, setShowFYPicker] = useState(false);
  const [expandedScheme, setExpandedScheme] = useState<string | null>(null);
  const [data, setData] = useState<CapitalGainsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fyOptions = useMemo(() => generateFYOptions(), []);

  const effectiveInvid = useMemo(() => {
    if (selectedMemberId === 0 || selectedMemberId === "0") return null;
    if (selectedMemberId !== null && selectedMemberId !== undefined) return String(selectedMemberId);
    if (user?.invid) return String(user.invid);
    return null;
  }, [selectedMemberId, user?.invid]);

  const isAllMembers = selectedMemberId === 0 || selectedMemberId === "0";

  const fetchData = useCallback(async () => {
    if (!user || !effectiveInvid) {
      setIsLoading(false);
      if (!user) setError('Please login to view this report');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
        invid: effectiveInvid,
      });
      
      const apiUrl = `${getApiUrl()}api/capital-gains?${params}`;
      const response = await fetch(apiUrl);
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.message || `Failed to fetch: ${response.status}`);
      }
      const result = await response.json();
      
      if (result.success) {
        setData(result);
        setError(null);
      } else {
        setError(result.message || 'Failed to load data');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load capital gains data');
    } finally {
      setIsLoading(false);
    }
  }, [user, selectedFY, effectiveInvid]);

  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (effectiveInvid) {
      fetchData();
    } else {
      setData(null);
    }
  }, [fetchData, effectiveInvid]);

  const [expandedTaxCategory, setExpandedTaxCategory] = useState<string | null>(null);

  const categoryFileLabels: Record<string, string> = { ltcg: 'Equity_LTCG', stcg: 'Equity_STCG', debt: 'Debt_Gains', dividend: 'Dividend_Income' };

  const downloadCategoryExcel = useCallback(async (category: string) => {
    if (!user || !effectiveInvid || isDownloading) return;
    setIsDownloading(true);
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
        invid: effectiveInvid,
        category,
      });
      const apiUrl = `${getApiUrl()}api/capital-gains-excel?${params}`;
      const investorName = (selectedMemberName || 'Investor').replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/ /g, '_');
      const label = categoryFileLabels[category] || 'Report';
      const filename = `${label}_${investorName}_FY${selectedFY}.xlsx`;

      if (Platform.OS === 'web') {
        const response = await fetch(apiUrl);
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const fileUri = `${FileSystem.cacheDirectory}${filename}`;
        const downloadResult = await FileSystem.downloadAsync(apiUrl, fileUri);
        if (downloadResult.status === 200) {
          await Sharing.shareAsync(downloadResult.uri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: `Save ${label.replace(/_/g, ' ')} Report`,
          });
        }
      }
    } catch (err: any) {
      console.error('Download failed:', err);
    } finally {
      setIsDownloading(false);
    }
  }, [user, selectedFY, effectiveInvid, isDownloading, selectedMemberName]);

  const shareCategoryOnWhatsApp = useCallback(async (category: string) => {
    if (!user || !effectiveInvid) return;
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
        invid: effectiveInvid,
        category,
      });
      const apiUrl = `${getApiUrl()}api/capital-gains-excel?${params}`;
      const investorName = (selectedMemberName || 'Investor').replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/ /g, '_');
      const label = categoryFileLabels[category] || 'Report';
      const filename = `${label}_${investorName}_FY${selectedFY}.xlsx`;

      if (Platform.OS === 'web') {
        const displayLabel = label.replace(/_/g, ' ');
        const message = `${displayLabel} Report for ${selectedMemberName || 'Investor'} - FY ${selectedFY}\n\nPlease find the attached report for your review.`;
        const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
      } else {
        const fileUri = `${FileSystem.cacheDirectory}${filename}`;
        const downloadResult = await FileSystem.downloadAsync(apiUrl, fileUri);
        if (downloadResult.status === 200) {
          await Sharing.shareAsync(downloadResult.uri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: `Share ${label.replace(/_/g, ' ')} Report`,
            UTI: 'com.microsoft.excel.xlsx',
          });
        }
      }
    } catch (err: any) {
      console.error('WhatsApp share failed:', err);
    }
  }, [user, selectedFY, effectiveInvid, selectedMemberName]);

  const getTaxCategory = (entry: CapitalGainEntry): 'ltcg125' | 'stcg20' | 'slab' => {
    if (entry.fundCategory === 'equity' && entry.gainType === 'LTCG') return 'ltcg125';
    if (entry.fundCategory === 'equity' && entry.gainType === 'STCG') return 'stcg20';
    return 'slab';
  };

  const dividendsByFolio = useMemo(() => {
    const map: Record<string, any[]> = {};
    (data?.dividendIncome || []).forEach((d: any) => {
      const key = d.folio || '';
      if (!map[key]) map[key] = [];
      map[key].push(d);
    });
    return map;
  }, [data?.dividendIncome]);

  const schemeGroups = useMemo(() => {
    if (!data?.entries) return [];
    
    const groups: Record<string, SchemeGroup> = {};
    
    data.entries.forEach(entry => {
      const taxCat = getTaxCategory(entry);
      const key = `${entry.schemeId || entry.schemeName}-${entry.folio}-${taxCat}`;
      if (!groups[key]) {
        groups[key] = {
          schemeName: entry.schemeName,
          schemeId: entry.schemeId,
          isin: entry.isin,
          folios: [],
          totalUnits: 0,
          totalCost: 0,
          totalSale: 0,
          totalGain: 0,
          entries: [],
          fundCategory: entry.fundCategory,
          taxCategory: taxCat,
        };
      }
      groups[key].totalUnits += entry.units;
      groups[key].totalCost += entry.costValue;
      groups[key].totalSale += entry.saleValue;
      groups[key].totalGain += entry.gain;
      groups[key].entries.push(entry);
      if (entry.folio && !groups[key].folios.includes(entry.folio)) {
        groups[key].folios.push(entry.folio);
      }
    });
    
    return Object.values(groups).sort((a, b) => b.totalSale - a.totalSale);
  }, [data?.entries]);

  const taxCategoryGroups = useMemo((): TaxCategoryGroup[] => {
    const ltcg125Schemes = schemeGroups.filter(g => g.taxCategory === 'ltcg125');
    const stcg20Schemes = schemeGroups.filter(g => g.taxCategory === 'stcg20');
    const slabSchemes = schemeGroups.filter(g => g.taxCategory === 'slab');

    return [
      {
        title: 'Equity LTCG',
        subtitle: 'Long Term Capital Gains',
        color: theme.success,
        schemes: ltcg125Schemes,
        totalGain: ltcg125Schemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
      {
        title: 'Equity STCG',
        subtitle: 'Short Term Capital Gains',
        color: theme.primary,
        schemes: stcg20Schemes,
        totalGain: stcg20Schemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
      {
        title: 'Gains at Slab Rate',
        subtitle: 'Debt / Other Gains',
        color: GOLDEN_COLOR,
        schemes: slabSchemes,
        totalGain: slabSchemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
    ].filter(group => group.schemes.length > 0);
  }, [schemeGroups, theme.success, theme.primary]);

  const handleSchemePress = useCallback((schemeId: string, schemeName: string) => {
    if (schemeId) {
      navigation.navigate('SchemeDetails', { schmId: schemeId, schemeName });
    }
  }, [navigation]);

  const toggleSchemeExpand = (key: string) => {
    setExpandedScheme(expandedScheme === key ? null : key);
  };

  if (isAllMembers) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <Feather name="users" size={48} color={theme.textSecondary} />
        <Text style={[styles.restrictionTitle, { color: theme.text }]}>Individual Member Required</Text>
        <Text style={[styles.restrictionText, { color: theme.textSecondary }]}>
          Capital Gain Tax Report is available only for individual members. Please select a specific family member from the dashboard.
        </Text>
      </View>
    );
  }

  if (isLoading && !data) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Generating Capital Gains Report...</Text>
        <Text style={[styles.loadingSubtext, { color: theme.textSecondary }]}>This may take a moment for grandfathering calculations</Text>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight }]}>
        <Feather name="alert-circle" size={48} color={theme.danger} />
        <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
        <Pressable style={[styles.retryButton, { backgroundColor: theme.primary }]} onPress={fetchData}>
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const summary = data?.summary;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingTop: headerHeight + Spacing.sm, paddingBottom: insets.bottom + Spacing.xl }]}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={fetchData} colors={[theme.primary]} />
        }
      >
        {selectedMemberName ? (
          <Text style={[styles.investorName, { color: theme.text }]}>{selectedMemberName}</Text>
        ) : null}

        <Pressable 
          style={[styles.fySelector, { backgroundColor: theme.cardBackground, borderColor: theme.border }]} 
          onPress={() => setShowFYPicker(!showFYPicker)}
        >
          <View style={styles.fySelectorContent}>
            <Text style={[styles.fySelectorLabel, { color: theme.textSecondary }]}>Financial Year</Text>
            <View style={styles.fySelectorValue}>
              <Text style={[styles.fySelectorText, { color: theme.text }]}>FY {selectedFY}</Text>
              <Feather name={showFYPicker ? 'chevron-up' : 'chevron-down'} size={20} color={theme.primary} />
            </View>
          </View>
        </Pressable>

        {showFYPicker ? (
          <View style={[styles.fyPickerContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ScrollView style={styles.fyPickerScroll} nestedScrollEnabled>
              {fyOptions.map((fy) => (
                <Pressable
                  key={fy}
                  style={[styles.fyOption, selectedFY === fy ? { backgroundColor: theme.primary + '15' } : undefined]}
                  onPress={() => {
                    setSelectedFY(fy);
                    setShowFYPicker(false);
                    setExpandedScheme(null);
                  }}
                >
                  <Text style={[styles.fyOptionText, { color: theme.text }, selectedFY === fy ? { color: theme.primary, fontWeight: '600' } : undefined]}>
                    FY {fy}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
          <Text style={styles.heroLabel}>Total Redeemed in FY {selectedFY}</Text>
          <Text style={styles.heroValue}>{formatCurrency(summary?.totalSaleValue || 0)}</Text>
          <View style={styles.heroRow}>
            <Text style={styles.heroSubtext}>{data?.transactionCount || 0} transaction{(data?.transactionCount || 0) !== 1 ? 's' : ''}</Text>
            {(data?.grandfatheredCount || 0) > 0 ? (
              <Text style={styles.heroSubtext}> | {data?.grandfatheredCount} grandfathered</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.bifurcationRow}>
          <View style={[styles.bifurcationCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Text style={[styles.bifurcationLabel, { color: theme.textSecondary }]}>Cost of Acquisition</Text>
            <Text style={[styles.bifurcationValue, { color: theme.text }]}>{formatCurrency(summary?.totalCostValue || 0)}</Text>
          </View>
          <View style={[styles.bifurcationCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Text style={[styles.bifurcationLabel, { color: theme.textSecondary }]}>Total Gain/Loss</Text>
            <Text style={[
              styles.bifurcationValue, 
              (summary?.totalGain || 0) >= 0 ? { color: theme.success } : { color: theme.danger }
            ]}>
              {(summary?.totalGain || 0) >= 0 ? '+' : ''}{formatCurrency(summary?.totalGain || 0)}
            </Text>
          </View>
        </View>

        <View style={[styles.taxBreakdownCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Text style={[styles.taxBreakdownTitle, { color: theme.text }]}>Tax Classification</Text>
          
          {[
            { key: 'ltcg', label: 'Equity LTCG', remarks: 'Long Term', color: theme.success, count: summary?.equityLTCG.count || 0, countLabel: 'transactions', saleValue: summary?.equityLTCG.saleValue || 0, costValue: summary?.equityLTCG.costValue || 0, actualCostValue: (summary?.equityLTCG as any)?.actualCostValue || 0, gain: summary?.equityLTCG.gain || 0 },
            { key: 'stcg', label: 'Equity STCG', remarks: 'Short Term', color: theme.primary, count: summary?.equitySTCG.count || 0, countLabel: 'transactions', saleValue: summary?.equitySTCG.saleValue || 0, costValue: summary?.equitySTCG.costValue || 0, actualCostValue: (summary?.equitySTCG as any)?.actualCostValue || 0, gain: summary?.equitySTCG.gain || 0 },
            { key: 'debt', label: 'Debt at Slab Rate', remarks: 'Slab Rate', color: GOLDEN_COLOR, count: summary?.debtGains.count || 0, countLabel: 'transactions', saleValue: summary?.debtGains.saleValue || 0, costValue: summary?.debtGains.costValue || 0, actualCostValue: (summary?.debtGains as any)?.actualCostValue || 0, gain: summary?.debtGains.gain || 0 },
            { key: 'dividend', label: 'Dividend Income', remarks: 'Income', color: '#9B59B6', count: data?.dividendIncome?.length || 0, countLabel: 'payouts', saleValue: 0, costValue: 0, actualCostValue: 0, gain: data?.totalDividendIncome || 0 },
          ].map((cat, catIdx, arr) => {
            const isExpCat = expandedTaxCategory === cat.key;
            const isLast = catIdx === arr.length - 1;
            const hasAdjustment = cat.actualCostValue > 0 && Math.abs(cat.actualCostValue - cat.costValue) > 0.01;
            return (
              <View key={cat.key}>
                <Pressable
                  style={[styles.taxRow, { borderBottomColor: isLast && !isExpCat ? 'transparent' : theme.border }]}
                  onPress={() => setExpandedTaxCategory(isExpCat ? null : cat.key)}
                >
                  <View style={styles.taxRowLeft}>
                    <View style={[styles.categoryDot, { backgroundColor: cat.color }]} />
                    <View style={styles.taxLabelColumn}>
                      <Text style={[styles.taxRowLabel, { color: theme.text }]}>{cat.label}</Text>
                      <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>{cat.count} {cat.countLabel}</Text>
                    </View>
                  </View>
                  <View style={styles.taxRowRightActions}>
                    <Text style={[styles.taxRowValue, cat.key === 'dividend' ? { color: cat.color } : (cat.gain >= 0 ? { color: theme.success } : { color: theme.danger })]}>
                      {cat.key === 'dividend' ? formatCurrency(cat.gain) : (cat.gain >= 0 ? '+' : '') + formatCurrency(cat.gain)}
                    </Text>
                    <View style={styles.taxRowIcons}>
                      <Pressable onPress={(e) => { e.stopPropagation(); downloadCategoryExcel(cat.key); }} hitSlop={8}>
                        <Feather name="download" size={14} color={theme.success} />
                      </Pressable>
                      <Pressable onPress={(e) => { e.stopPropagation(); shareCategoryOnWhatsApp(cat.key); }} hitSlop={8}>
                        <Feather name="message-circle" size={14} color="#25D366" />
                      </Pressable>
                      <Feather name={isExpCat ? 'chevron-up' : 'chevron-down'} size={14} color={theme.textSecondary} />
                    </View>
                  </View>
                </Pressable>

                {isExpCat ? (
                  <View style={[styles.taxCatDetails, { backgroundColor: theme.background, borderBottomColor: isLast ? 'transparent' : theme.border }]}>
                    {cat.key !== 'dividend' ? (
                      cat.count > 0 ? (
                        <View style={styles.taxSummaryTable}>
                          <View style={[styles.taxSummaryRow, { borderBottomColor: theme.border }]}>
                            <Text style={[styles.taxSummaryLabel, { color: theme.textSecondary }]}>Cost (Actual)</Text>
                            <Text style={[styles.taxSummaryValue, { color: theme.text }]}>{formatFullCurrency(cat.actualCostValue)}</Text>
                          </View>
                          {hasAdjustment ? (
                            <View style={[styles.taxSummaryRow, { borderBottomColor: theme.border }]}>
                              <Text style={[styles.taxSummaryLabel, { color: theme.textSecondary }]}>Cost (Adjusted)</Text>
                              <Text style={[styles.taxSummaryValue, { color: theme.text }]}>{formatFullCurrency(cat.costValue)}</Text>
                            </View>
                          ) : null}
                          <View style={[styles.taxSummaryRow, { borderBottomColor: theme.border }]}>
                            <Text style={[styles.taxSummaryLabel, { color: theme.textSecondary }]}>Redemption Value</Text>
                            <Text style={[styles.taxSummaryValue, { color: theme.text }]}>{formatFullCurrency(cat.saleValue)}</Text>
                          </View>
                          <View style={[styles.taxSummaryRow, { borderBottomColor: theme.border }]}>
                            <Text style={[styles.taxSummaryLabel, { color: theme.textSecondary }]}>Income ({cat.remarks})</Text>
                            <Text style={[styles.taxSummaryValue, cat.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                              {cat.gain >= 0 ? '+' : ''}{formatFullCurrency(cat.gain)}
                            </Text>
                          </View>
                          {hasAdjustment ? (
                            <View style={[styles.taxSummaryRow, { borderBottomColor: 'transparent' }]}>
                              <Text style={[styles.taxSummaryLabel, { color: theme.textSecondary }]}>PnL (w/o adjustment)</Text>
                              <Text style={[styles.taxSummaryValue, (cat.saleValue - cat.actualCostValue) >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                                {(cat.saleValue - cat.actualCostValue) >= 0 ? '+' : ''}{formatFullCurrency(cat.saleValue - cat.actualCostValue)}
                              </Text>
                            </View>
                          ) : null}
                          <View style={[styles.taxSummaryNote, { backgroundColor: theme.primary + '06' }]}>
                            <Feather name="file-text" size={12} color={theme.primary} />
                            <Text style={[styles.taxSummaryNoteText, { color: theme.primary }]}>
                              Download Excel for {cat.count} transaction details
                            </Text>
                          </View>
                        </View>
                      ) : (
                        <Text style={[styles.taxCatEmpty, { color: theme.textSecondary }]}>No transactions in this category</Text>
                      )
                    ) : (
                      (data?.dividendIncome?.length || 0) > 0 ? (
                        <View>
                          {(data?.dividendIncome || []).map((div: any, idx: number) => (
                            <View key={`div-${idx}`} style={[styles.taxCatDetailRow, { borderBottomColor: theme.border }]}>
                              <View style={styles.taxCatDetailLeft}>
                                <Text style={[styles.taxCatSchemeName, { color: theme.text }]} numberOfLines={1}>{div.schemeName}</Text>
                                <Text style={[styles.taxCatMeta, { color: theme.textSecondary }]}>{div.date} | Folio: {div.folio}</Text>
                              </View>
                              <Text style={[styles.taxCatGain, { color: '#9B59B6' }]}>{formatFullCurrency(div.amount)}</Text>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <Text style={[styles.taxCatEmpty, { color: theme.textSecondary }]}>No dividend payouts in this period</Text>
                      )
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}

          <View style={[styles.taxNote, { backgroundColor: theme.primary + '08' }]}>
            <Feather name="info" size={14} color={theme.primary} />
            <Text style={[styles.taxNoteText, { color: theme.primary }]}>
              Imp: Use your Long Term Exemption limit before paying any Tax on your Capital Gain
            </Text>
          </View>
        </View>

        <View style={styles.schemesHeader}>
          <Text style={[styles.schemesTitle, { color: theme.text }]}>Scheme-wise Breakdown</Text>
          <Text style={[styles.schemesCount, { color: theme.textSecondary }]}>{schemeGroups.length} scheme{schemeGroups.length !== 1 ? 's' : ''}</Text>
        </View>

        {schemeGroups.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Feather name="file-text" size={40} color={theme.textSecondary} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redemptions found for FY {selectedFY}</Text>
          </View>
        ) : (
          taxCategoryGroups.map((taxGroup) => (
            <View key={taxGroup.title} style={styles.taxCategorySection}>
              <View style={[styles.taxCategoryHeader, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                <View style={styles.taxCategoryHeaderLeft}>
                  <View style={[styles.taxCategoryDot, { backgroundColor: taxGroup.color }]} />
                  <View>
                    <Text style={[styles.taxCategoryTitle, { color: theme.text }]}>{taxGroup.title}</Text>
                    <Text style={[styles.taxCategorySubtitle, { color: theme.textSecondary }]}>{taxGroup.subtitle} | {taxGroup.schemes.length} scheme{taxGroup.schemes.length !== 1 ? 's' : ''}</Text>
                  </View>
                </View>
                <Text style={[styles.taxCategoryTotal, taxGroup.totalGain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                  {taxGroup.totalGain >= 0 ? '+' : ''}{formatCurrency(taxGroup.totalGain)}
                </Text>
              </View>

              {taxGroup.schemes.map((group) => {
                const key = `${group.schemeId || group.schemeName}-${group.folios.join(',')}-${group.taxCategory}`;
                const isExpanded = expandedScheme === key;
                
                return (
                  <View key={key} style={[styles.schemeCard, styles.schemeCardNested, { backgroundColor: theme.cardBackground, borderColor: theme.border, borderLeftColor: taxGroup.color }]}>
                    <Pressable style={styles.schemeHeader} onPress={() => toggleSchemeExpand(key)}>
                      <View style={styles.schemeInfoFull}>
                        <View style={styles.schemeTopRow}>
                          <View style={styles.schemeNameRow}>
                            <Pressable onPress={() => handleSchemePress(group.schemeId, group.schemeName)} style={styles.schemeNamePress}>
                              <Text style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>{group.schemeName}</Text>
                            </Pressable>
                          </View>
                          <Feather name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
                        </View>
                        
                        <View style={styles.schemeMetaRow}>
                          {group.folios.map((folio) => (
                            <Text key={folio} style={[styles.folioText, { color: theme.textSecondary }]}>
                              Folio: {folio}
                            </Text>
                          ))}
                        </View>

                        <View style={styles.schemeValuesRow}>
                          <View style={styles.schemeValueItem}>
                            <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Redeemed</Text>
                            <Text style={[styles.schemeRedeemed, { color: theme.text }]}>{formatCurrency(group.totalSale)}</Text>
                          </View>
                          <View style={styles.schemeValueItem}>
                            <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Cost</Text>
                            <Text style={[styles.schemeCost, { color: theme.text }]}>{formatCurrency(group.totalCost)}</Text>
                          </View>
                          <View style={styles.schemeValueItem}>
                            <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                            <Text style={[styles.schemeGain, group.totalGain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                              {group.totalGain >= 0 ? '+' : ''}{formatCurrency(group.totalGain)}
                            </Text>
                          </View>
                        </View>
                      </View>
                    </Pressable>

                    {isExpanded ? (
                      <View style={[styles.schemeDetails, { borderTopColor: theme.border }]}>
                        <View style={styles.detailTableHeader}>
                          <Text style={[styles.detailHeaderCell, styles.detailCellDate, { color: theme.textSecondary }]}>Redemption</Text>
                          <Text style={[styles.detailHeaderCell, styles.detailCellPurchase, { color: theme.textSecondary }]}>Purchase</Text>
                          <Text style={[styles.detailHeaderCell, styles.detailCellAmount, { color: theme.textSecondary }]}>Capital Gain</Text>
                        </View>

                        {group.entries.map((entry, idx) => {
                          const actualCost = entry.originalCostValue || entry.costValue;
                          const hasGF = entry.grandfathered && Math.abs(actualCost - entry.costValue) > 0.01;
                          return (
                            <View key={`${entry.folio}-${entry.saleDate}-${idx}`} style={[styles.detailTableRow, { borderBottomColor: theme.border }]}>
                              <View style={[styles.detailCell, styles.detailCellDate]}>
                                <Text style={[styles.detailDateText, { color: theme.text }]}>{entry.saleDate}</Text>
                                <Text style={[styles.detailNavSubtext, { color: theme.textSecondary }]}>{entry.units.toFixed(3)} u @ {entry.saleNav.toFixed(2)}</Text>
                                <Text style={[styles.detailNavSubtext, { color: theme.text }]}>{formatFullCurrency(entry.saleValue)}</Text>
                              </View>
                              <View style={[styles.detailCell, styles.detailCellPurchase]}>
                                <Text style={[styles.detailDateText, { color: theme.text }]}>{entry.purchaseDate}</Text>
                                <Text style={[styles.detailNavSubtext, { color: theme.textSecondary }]}>
                                  {hasGF ? 'Actual: ' + formatFullCurrency(actualCost) : formatFullCurrency(entry.costValue)}
                                </Text>
                                {hasGF ? (
                                  <View style={styles.gfRow}>
                                    <Text style={[styles.detailNavSubtext, { color: theme.success }]}>GF: {formatFullCurrency(entry.costValue)}</Text>
                                  </View>
                                ) : null}
                                <Text style={[styles.holdingText, { color: theme.textSecondary }]}>{entry.holdingPeriod}</Text>
                              </View>
                              <View style={[styles.detailCell, styles.detailCellAmount]}>
                                <View style={[styles.gainTypeBadge, { backgroundColor: (entry.gainType === 'LTCG' ? theme.success : GOLDEN_COLOR) + '20' }]}>
                                  <Text style={[styles.gainTypeText, { color: entry.gainType === 'LTCG' ? theme.success : GOLDEN_COLOR }]}>{entry.gainType}</Text>
                                </View>
                                <Text style={[styles.detailGainText, entry.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                                  {entry.gain >= 0 ? '+' : ''}{formatFullCurrency(entry.gain)}
                                </Text>
                              </View>
                            </View>
                          );
                        })}

                        {(() => {
                          const folioDivs = group.folios.flatMap(f => dividendsByFolio[f] || []);
                          if (folioDivs.length === 0) return null;
                          const divTotal = folioDivs.reduce((s: number, d: any) => s + (d.amount || 0), 0);
                          return (
                            <View style={[styles.divInlineSection, { borderTopColor: theme.border }]}>
                              <Text style={[styles.divInlineTitle, { color: '#9B59B6' }]}>Dividend / IDCW Paid</Text>
                              {folioDivs.map((div: any, di: number) => (
                                <View key={`fdiv-${di}`} style={[styles.divInlineRow, { borderBottomColor: theme.border }]}>
                                  <Text style={[styles.detailNavSubtext, { color: theme.textSecondary }]}>{div.date}</Text>
                                  <Text style={[styles.detailNavSubtext, { color: '#9B59B6' }]}>{formatFullCurrency(div.amount)}</Text>
                                </View>
                              ))}
                              <View style={styles.divInlineRow}>
                                <Text style={[styles.divInlineTotalLabel, { color: theme.text }]}>Div Total</Text>
                                <Text style={[styles.divInlineTotalValue, { color: '#9B59B6' }]}>{formatFullCurrency(divTotal)}</Text>
                              </View>
                            </View>
                          );
                        })()}

                        <View style={[styles.detailTotalRow, { backgroundColor: theme.primary + '08' }]}>
                          <Text style={[styles.detailTotalLabel, { color: theme.text }]}>Total ({group.entries.length} txns)</Text>
                          <Text style={[styles.detailTotalUnits, { color: theme.text }]}>
                            Sale: {formatFullCurrency(group.totalSale)} | Cost: {formatFullCurrency(group.totalCost)}
                          </Text>
                          <Text style={[styles.detailTotalGain, group.totalGain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                            {group.totalGain >= 0 ? '+' : ''}{formatFullCurrency(group.totalGain)}
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))
        )}

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
  },
  restrictionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: Spacing.md,
    textAlign: 'center',
  },
  restrictionText: {
    fontSize: 14,
    marginTop: Spacing.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  investorName: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: Spacing.md,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  loadingSubtext: {
    marginTop: Spacing.xs,
    fontSize: 12,
  },
  errorText: {
    marginTop: Spacing.md,
    fontSize: 14,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  fySelector: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  fySelectorContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fySelectorLabel: {
    fontSize: 12,
  },
  fySelectorValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  fySelectorText: {
    fontSize: 16,
    fontWeight: '600',
  },
  fyPickerContainer: {
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    maxHeight: 200,
  },
  fyPickerScroll: {
    padding: Spacing.sm,
  },
  fyOption: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  fyOptionText: {
    fontSize: 14,
  },
  heroCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    alignItems: 'center',
  },
  heroLabel: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: Spacing.xs,
  },
  heroValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  heroSubtext: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  bifurcationRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  bifurcationCard: {
    flex: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  bifurcationLabel: {
    fontSize: 11,
    marginBottom: Spacing.xs,
  },
  bifurcationValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  taxBreakdownCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1,
  },
  taxBreakdownTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Spacing.md,
  },
  taxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  taxRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: Spacing.sm,
  },
  taxRowLabel: {
    fontSize: 13,
  },
  taxLabelColumn: {
    flex: 1,
  },
  taxSubLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  taxRowRight: {
    alignItems: 'flex-end',
  },
  taxRowValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  taxRowRightActions: {
    alignItems: 'flex-end',
    gap: 4,
  },
  taxRowIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  taxCatDetails: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
  },
  taxCatDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  taxCatDetailLeft: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  taxCatSchemeName: {
    fontSize: 12,
    fontWeight: '500',
  },
  taxCatMeta: {
    fontSize: 10,
    marginTop: 1,
  },
  taxCatGain: {
    fontSize: 12,
    fontWeight: '600',
  },
  taxCatEmpty: {
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  taxSummaryTable: {
    paddingVertical: Spacing.xs,
  },
  taxSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  taxSummaryLabel: {
    fontSize: 12,
    fontWeight: '400',
  },
  taxSummaryValue: {
    fontSize: 13,
    fontWeight: '600',
  },
  taxSummaryNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  taxSummaryNoteText: {
    fontSize: 11,
    fontWeight: '500',
  },
  taxNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  taxNoteText: {
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
    fontWeight: '500',
  },
  schemesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  schemesTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  schemesCount: {
    fontSize: 12,
  },
  emptyState: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
  },
  emptyText: {
    fontSize: 14,
    marginTop: Spacing.md,
    textAlign: 'center',
  },
  taxCategorySection: {
    marginBottom: Spacing.lg,
  },
  taxCategoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  taxCategoryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  taxCategoryDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: Spacing.sm,
  },
  taxCategoryTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  taxCategorySubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  taxCategoryTotal: {
    fontSize: 15,
    fontWeight: '600',
  },
  schemeCard: {
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  schemeCardNested: {
    marginLeft: Spacing.sm,
    borderLeftWidth: 3,
  },
  schemeHeader: {
    padding: Spacing.md,
  },
  schemeInfoFull: {
    flex: 1,
  },
  schemeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  schemeNameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
    marginRight: Spacing.sm,
  },
  schemeNamePress: {
    flex: 1,
  },
  schemeName: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  schemeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 4,
    gap: 6,
  },
  folioText: {
    fontSize: 10,
  },
  schemeValuesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
  },
  schemeValueItem: {
    alignItems: 'center',
    flex: 1,
  },
  schemeValueLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  schemeRedeemed: {
    fontSize: 14,
    fontWeight: '600',
  },
  schemeCost: {
    fontSize: 13,
    fontWeight: '500',
  },
  schemeGain: {
    fontSize: 13,
    fontWeight: '600',
  },
  schemeDetails: {
    borderTopWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  detailTableHeader: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  detailHeaderCell: {
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  detailTableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-start',
  },
  detailCell: {
    justifyContent: 'flex-start',
  },
  detailCellDate: {
    flex: 3,
  },
  detailCellPurchase: {
    flex: 3,
  },
  detailCellNav: {
    flex: 2,
    alignItems: 'flex-end',
  },
  detailCellUnits: {
    flex: 1.5,
    alignItems: 'flex-end',
  },
  detailCellAmount: {
    flex: 2,
    alignItems: 'flex-end',
  },
  gfRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  divInlineSection: {
    borderTopWidth: 1,
    paddingTop: Spacing.xs,
    marginTop: Spacing.xs,
  },
  divInlineTitle: {
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: Spacing.sm,
    paddingBottom: 4,
  },
  divInlineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  divInlineTotalLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  divInlineTotalValue: {
    fontSize: 11,
    fontWeight: '600',
  },
  detailDateText: {
    fontSize: 11,
    fontWeight: '500',
  },
  detailDateSubtext: {
    fontSize: 10,
    marginTop: 1,
  },
  detailBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 4,
  },
  gainTypeBadge: {
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  gainTypeText: {
    fontSize: 8,
    fontWeight: '700',
  },
  holdingText: {
    fontSize: 9,
  },
  detailNavText: {
    fontSize: 11,
    fontWeight: '500',
  },
  detailNavSubtext: {
    fontSize: 10,
    marginTop: 1,
  },
  grandfatherLabel: {
    fontSize: 8,
    fontWeight: '700',
    marginTop: 2,
  },
  detailUnitsText: {
    fontSize: 11,
  },
  detailGainText: {
    fontSize: 11,
    fontWeight: '600',
  },
  detailTaxRate: {
    fontSize: 9,
    marginTop: 2,
  },
  detailTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    marginTop: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  detailTotalLabel: {
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  detailTotalUnits: {
    fontSize: 11,
    marginRight: Spacing.md,
  },
  detailTotalGain: {
    fontSize: 12,
    fontWeight: '700',
  },
  dividendSection: {
    marginTop: Spacing.lg,
  },
  dividendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  dividendHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: Spacing.sm,
  },
  dividendTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  dividendSubtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  dividendTotal: {
    fontSize: 15,
    fontWeight: '700',
  },
  dividendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    marginBottom: 4,
    marginLeft: Spacing.md,
  },
  dividendRowLeft: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  dividendSchemeName: {
    fontSize: 12,
    fontWeight: '500',
  },
  dividendMeta: {
    fontSize: 10,
    marginTop: 2,
  },
  dividendAmount: {
    fontSize: 13,
    fontWeight: '600',
  },
});

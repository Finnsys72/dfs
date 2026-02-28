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

  const downloadExcel = useCallback(async () => {
    if (!user || !effectiveInvid || isDownloading) return;
    setIsDownloading(true);
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
        invid: effectiveInvid,
      });
      const apiUrl = `${getApiUrl()}api/capital-gains-excel?${params}`;
      const investorName = (selectedMemberName || 'Investor').replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/ /g, '_');
      const filename = `Capital_Gains_${investorName}_FY${selectedFY}.xlsx`;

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
            dialogTitle: 'Save Capital Gains Report',
          });
        }
      }
    } catch (err: any) {
      console.error('Download failed:', err);
    } finally {
      setIsDownloading(false);
    }
  }, [user, selectedFY, effectiveInvid, isDownloading, selectedMemberName]);

  const shareOnWhatsApp = useCallback(async () => {
    if (!user || !effectiveInvid) return;
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
        invid: effectiveInvid,
      });
      const apiUrl = `${getApiUrl()}api/capital-gains-excel?${params}`;
      const investorName = (selectedMemberName || 'Investor').replace(/[^a-zA-Z0-9 ]/g, '').trim().replace(/ /g, '_');
      const filename = `Capital_Gains_${investorName}_FY${selectedFY}.xlsx`;

      if (Platform.OS === 'web') {
        const message = `Capital Gains Tax Report for ${selectedMemberName || 'Investor'} - FY ${selectedFY}\n\nPlease find the attached Capital Gains report for your review.`;
        const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
      } else {
        const fileUri = `${FileSystem.cacheDirectory}${filename}`;
        const downloadResult = await FileSystem.downloadAsync(apiUrl, fileUri);
        if (downloadResult.status === 200) {
          await Sharing.shareAsync(downloadResult.uri, {
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            dialogTitle: 'Share Capital Gains Report via WhatsApp',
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
          
          <View style={[styles.taxRow, { borderBottomColor: theme.border }]}>
            <View style={styles.taxRowLeft}>
              <View style={[styles.categoryDot, { backgroundColor: theme.success }]} />
              <View style={styles.taxLabelColumn}>
                <Text style={[styles.taxRowLabel, { color: theme.text }]}>Equity LTCG</Text>
                <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>{summary?.equityLTCG.count || 0} transactions</Text>
              </View>
            </View>
            <Text style={[styles.taxRowValue, (summary?.equityLTCG.gain || 0) >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary?.equityLTCG.gain || 0)}
            </Text>
          </View>

          <View style={[styles.taxRow, { borderBottomColor: theme.border }]}>
            <View style={styles.taxRowLeft}>
              <View style={[styles.categoryDot, { backgroundColor: theme.primary }]} />
              <View style={styles.taxLabelColumn}>
                <Text style={[styles.taxRowLabel, { color: theme.text }]}>Equity STCG</Text>
                <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>{summary?.equitySTCG.count || 0} transactions</Text>
              </View>
            </View>
            <Text style={[styles.taxRowValue, (summary?.equitySTCG.gain || 0) >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary?.equitySTCG.gain || 0)}
            </Text>
          </View>

          <View style={[styles.taxRow, { borderBottomColor: theme.border }]}>
            <View style={styles.taxRowLeft}>
              <View style={[styles.categoryDot, { backgroundColor: GOLDEN_COLOR }]} />
              <View style={styles.taxLabelColumn}>
                <Text style={[styles.taxRowLabel, { color: theme.text }]}>Debt at Slab Rate</Text>
                <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>{summary?.debtGains.count || 0} transactions</Text>
              </View>
            </View>
            <Text style={[styles.taxRowValue, (summary?.debtGains.gain || 0) >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary?.debtGains.gain || 0)}
            </Text>
          </View>

          <View style={[styles.taxRow, { borderBottomColor: 'transparent' }]}>
            <View style={styles.taxRowLeft}>
              <View style={[styles.categoryDot, { backgroundColor: '#9B59B6' }]} />
              <View style={styles.taxLabelColumn}>
                <Text style={[styles.taxRowLabel, { color: theme.text }]}>Dividend Income at Slab Rate</Text>
                <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>{data?.dividendIncome?.length || 0} payout{(data?.dividendIncome?.length || 0) !== 1 ? 's' : ''}</Text>
              </View>
            </View>
            <Text style={[styles.taxRowValue, { color: '#9B59B6' }]}>
              {formatCurrency(data?.totalDividendIncome || 0)}
            </Text>
          </View>

          <View style={[styles.taxNote, { backgroundColor: theme.primary + '08' }]}>
            <Feather name="info" size={14} color={theme.primary} />
            <Text style={[styles.taxNoteText, { color: theme.primary }]}>
              Imp: Use your Long Term Exemption limit before paying any Tax on your Capital Gain
            </Text>
          </View>
        </View>

        <View style={styles.actionButtonsRow}>
          <Pressable
            style={[styles.actionButton, { backgroundColor: theme.success }]}
            onPress={downloadExcel}
            disabled={isDownloading}
          >
            {isDownloading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Feather name="download" size={16} color="#fff" />
            )}
            <Text style={styles.actionButtonText}>
              {isDownloading ? 'Preparing...' : 'Download Excel'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.actionButton, { backgroundColor: '#25D366' }]}
            onPress={shareOnWhatsApp}
          >
            <Feather name="share-2" size={16} color="#fff" />
            <Text style={styles.actionButtonText}>Share with CA</Text>
          </Pressable>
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
                          <Text style={[styles.detailHeaderCell, styles.detailCellDate, { color: theme.textSecondary }]}>Sale / Purchase</Text>
                          <Text style={[styles.detailHeaderCell, styles.detailCellNav, { color: theme.textSecondary }]}>NAV (S/P)</Text>
                          <Text style={[styles.detailHeaderCell, styles.detailCellUnits, { color: theme.textSecondary }]}>Units</Text>
                          <Text style={[styles.detailHeaderCell, styles.detailCellAmount, { color: theme.textSecondary }]}>Gain</Text>
                        </View>

                        {group.entries.map((entry, idx) => (
                          <View key={`${entry.folio}-${entry.saleDate}-${idx}`} style={[styles.detailTableRow, { borderBottomColor: theme.border }]}>
                            <View style={[styles.detailCell, styles.detailCellDate]}>
                              <Text style={[styles.detailDateText, { color: theme.text }]}>{entry.saleDate}</Text>
                              <Text style={[styles.detailDateSubtext, { color: theme.textSecondary }]}>{entry.purchaseDate}</Text>
                              <View style={styles.detailBadgeRow}>
                                <View style={[styles.gainTypeBadge, { backgroundColor: (entry.gainType === 'LTCG' ? theme.success : GOLDEN_COLOR) + '20' }]}>
                                  <Text style={[styles.gainTypeText, { color: entry.gainType === 'LTCG' ? theme.success : GOLDEN_COLOR }]}>{entry.gainType}</Text>
                                </View>
                                <Text style={[styles.holdingText, { color: theme.textSecondary }]}>{entry.holdingPeriod}</Text>
                              </View>
                            </View>
                            <View style={[styles.detailCell, styles.detailCellNav]}>
                              <Text style={[styles.detailNavText, { color: theme.text }]}>{entry.saleNav.toFixed(4)}</Text>
                              <Text style={[styles.detailNavSubtext, { color: theme.textSecondary }]}>{entry.purchaseNav.toFixed(4)}</Text>
                              {entry.grandfathered ? (
                                <Text style={[styles.grandfatherLabel, { color: theme.success }]}>GF</Text>
                              ) : null}
                            </View>
                            <View style={[styles.detailCell, styles.detailCellUnits]}>
                              <Text style={[styles.detailUnitsText, { color: theme.text }]}>{entry.units.toFixed(3)}</Text>
                            </View>
                            <View style={[styles.detailCell, styles.detailCellAmount]}>
                              <Text style={[styles.detailGainText, entry.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                                {entry.gain >= 0 ? '+' : ''}{formatFullCurrency(entry.gain)}
                              </Text>
                            </View>
                          </View>
                        ))}

                        <View style={[styles.detailTotalRow, { backgroundColor: theme.primary + '08' }]}>
                          <Text style={[styles.detailTotalLabel, { color: theme.text }]}>Total</Text>
                          <Text style={[styles.detailTotalUnits, { color: theme.text }]}>{group.totalUnits.toFixed(3)} units</Text>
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

        {data?.dividendIncome && data.dividendIncome.length > 0 ? (
          <View style={styles.dividendSection}>
            <View style={[styles.dividendHeader, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <View style={styles.dividendHeaderLeft}>
                <View style={[styles.taxCategoryDot, { backgroundColor: GOLDEN_COLOR }]} />
                <View>
                  <Text style={[styles.dividendTitle, { color: theme.text }]}>Dividend / IDCW Income</Text>
                  <Text style={[styles.dividendSubtitle, { color: theme.textSecondary }]}>Taxed as per income slab | {data.dividendIncome.length} payout{data.dividendIncome.length !== 1 ? 's' : ''}</Text>
                </View>
              </View>
              <Text style={[styles.dividendTotal, { color: GOLDEN_COLOR }]}>
                {formatCurrency(data.totalDividendIncome || 0)}
              </Text>
            </View>
            {data.dividendIncome.map((div, idx) => (
              <View key={`div-${idx}`} style={[styles.dividendRow, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                <View style={styles.dividendRowLeft}>
                  <Text style={[styles.dividendSchemeName, { color: theme.text }]} numberOfLines={1}>{div.schemeName}</Text>
                  <Text style={[styles.dividendMeta, { color: theme.textSecondary }]}>{div.date} | Folio: {div.folio}</Text>
                </View>
                <Text style={[styles.dividendAmount, { color: GOLDEN_COLOR }]}>{formatFullCurrency(div.amount)}</Text>
              </View>
            ))}
          </View>
        ) : null}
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
  actionButtonsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
    paddingVertical: Spacing.sm + 2,
    borderRadius: BorderRadius.lg,
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  exemptionNote: {
    fontSize: 10,
    marginTop: 2,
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
  detailCellNav: {
    flex: 2,
    alignItems: 'flex-end',
  },
  detailCellUnits: {
    flex: 1.5,
    alignItems: 'flex-end',
  },
  detailCellAmount: {
    flex: 2.5,
    alignItems: 'flex-end',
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

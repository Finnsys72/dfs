import React, { useState, useMemo, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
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
  fundCategory: 'equity' | 'hybrid' | 'debt';
  gainType: 'STCG' | 'LTCG';
  taxRate: string;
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

interface CapitalGainsResponse {
  success: boolean;
  fy: string;
  entries: CapitalGainEntry[];
  summary: {
    equitySTCG: GainSummary;
    equityLTCG: GainSummary & { exemption: number; taxableGain: number };
    hybridSTCG: GainSummary;
    hybridLTCG: GainSummary;
    debtGains: GainSummary;
    totalGain: number;
    totalSaleValue: number;
    totalCostValue: number;
  };
  transactionCount: number;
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
  fundCategory: 'equity' | 'hybrid' | 'debt';
  taxCategory: 'ltcg125' | 'stcg20' | 'slab';
  avgHoldingDays: number;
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
  const formatted = absNum.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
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

const ITEMS_PER_PAGE = 10;

export default function CapitalGainTaxScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  
  const [selectedFY, setSelectedFY] = useState<string>(() => {
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth();
    const startFY = currentMonth >= 3 ? currentYear : currentYear - 1;
    return `${startFY}-${(startFY + 1).toString().slice(-2)}`;
  });
  const [showFYPicker, setShowFYPicker] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedScheme, setExpandedScheme] = useState<string | null>(null);
  const [data, setData] = useState<CapitalGainsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fyOptions = useMemo(() => generateFYOptions(), []);

  const fetchData = useCallback(async () => {
    if (!user) {
      console.log('CapitalGainTax: No user found');
      setIsLoading(false);
      setError('Please login to view this report');
      return;
    }
    
    console.log('CapitalGainTax: Fetching data for', user.usr);
    setIsLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
      });
      
      if (selectedMemberId) {
        params.append('invid', String(selectedMemberId));
      }
      if (groupId) {
        params.append('group_id', String(groupId));
      }
      
      const apiUrl = `${getApiUrl()}api/capital-gains?${params}`;
      console.log('CapitalGainTax: API URL', apiUrl);
      
      const response = await fetch(apiUrl);
      console.log('CapitalGainTax: Response status', response.status);
      if (!response.ok) throw new Error(`Failed to fetch: ${response.status}`);
      const result = await response.json();
      
      if (result.success) {
        setData(result);
      } else {
        setError(result.message || 'Failed to load data');
      }
    } catch (err) {
      setError('Failed to load capital gains data');
    } finally {
      setIsLoading(false);
    }
  }, [user, selectedFY, selectedMemberId, groupId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getTaxCategory = (entry: CapitalGainEntry): 'ltcg125' | 'stcg20' | 'slab' => {
    if (entry.fundCategory === 'equity' && entry.gainType === 'LTCG') return 'ltcg125';
    if (entry.fundCategory === 'hybrid' && entry.gainType === 'LTCG') return 'ltcg125';
    if (entry.fundCategory === 'equity' && entry.gainType === 'STCG') return 'stcg20';
    return 'slab';
  };

  const schemeGroups = useMemo(() => {
    if (!data?.entries) return [];
    
    const groups: Record<string, SchemeGroup> = {};
    
    data.entries.forEach(entry => {
      const taxCat = getTaxCategory(entry);
      const key = `${entry.schemeId || entry.schemeName}-${entry.isin}-${taxCat}`;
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
          avgHoldingDays: 0,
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
    
    // Calculate weighted average holding days for each group
    Object.values(groups).forEach(group => {
      if (group.totalUnits > 0) {
        const weightedDays = group.entries.reduce((sum, e) => sum + (e.holdingDays * e.units), 0);
        group.avgHoldingDays = Math.round(weightedDays / group.totalUnits);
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
        title: 'Gains Taxable @ 12.5% LTCG',
        subtitle: 'Equity + Hybrid Long Term',
        color: theme.success,
        schemes: ltcg125Schemes,
        totalGain: ltcg125Schemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
      {
        title: 'Gains Taxable @ 20% STCG',
        subtitle: 'Equity Short Term',
        color: theme.primary,
        schemes: stcg20Schemes,
        totalGain: stcg20Schemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
      {
        title: 'Gains to Add to Your Slab',
        subtitle: 'Hybrid STCG + Debt Gains',
        color: GOLDEN_COLOR,
        schemes: slabSchemes,
        totalGain: slabSchemes.reduce((sum, s) => sum + s.totalGain, 0),
      },
    ].filter(group => group.schemes.length > 0);
  }, [schemeGroups, theme.success, theme.primary]);

  const paginatedSchemes = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return schemeGroups.slice(start, start + ITEMS_PER_PAGE);
  }, [schemeGroups, currentPage]);

  const totalPages = Math.ceil(schemeGroups.length / ITEMS_PER_PAGE);

  const handleSchemePress = useCallback((schemeId: string, schemeName: string) => {
    if (schemeId) {
      navigation.navigate('SchemeDetails', { schmId: schemeId, schemeName });
    }
  }, [navigation]);

  const handleFolioPress = useCallback((folio: string, schemeName: string) => {
    if (folio) {
      navigation.navigate('SOADetails', { folio, schemeName });
    }
  }, [navigation]);

  const getCategoryColor = (category: 'equity' | 'hybrid' | 'debt') => {
    switch (category) {
      case 'equity': return theme.primary;
      case 'hybrid': return GOLDEN_COLOR;
      case 'debt': return theme.textSecondary;
    }
  };

  const getGainTypeColor = (gainType: 'STCG' | 'LTCG') => {
    return gainType === 'LTCG' ? theme.success : GOLDEN_COLOR;
  };

  const toggleSchemeExpand = (key: string) => {
    setExpandedScheme(expandedScheme === key ? null : key);
  };

  if (isLoading && !data) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading Capital Gains Report...</Text>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot }]}>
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
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xl }]}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={fetchData} colors={[theme.primary]} />
        }
      >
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

        {showFYPicker && (
          <View style={[styles.fyPickerContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ScrollView style={styles.fyPickerScroll} nestedScrollEnabled>
              {fyOptions.map((fy) => (
                <Pressable
                  key={fy}
                  style={[styles.fyOption, selectedFY === fy && { backgroundColor: theme.primary + '15' }]}
                  onPress={() => {
                    setSelectedFY(fy);
                    setShowFYPicker(false);
                    setCurrentPage(1);
                    setExpandedScheme(null);
                  }}
                >
                  <Text style={[styles.fyOptionText, { color: theme.text }, selectedFY === fy && { color: theme.primary, fontWeight: '600' }]}>
                    FY {fy}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        <View style={[styles.heroCard, { backgroundColor: theme.primary }]}>
          <Text style={styles.heroLabel}>Total Redeemed in FY {selectedFY}</Text>
          <Text style={styles.heroValue}>{formatCurrency(summary?.totalSaleValue || 0)}</Text>
          <Text style={styles.heroSubtext}>{data?.transactionCount || 0} transaction{(data?.transactionCount || 0) !== 1 ? 's' : ''}</Text>
        </View>

        <View style={styles.bifurcationRow}>
          <View style={[styles.bifurcationCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Text style={[styles.bifurcationLabel, { color: theme.textSecondary }]}>Cost of Redemptions</Text>
            <Text style={[styles.bifurcationValue, { color: theme.text }]}>{formatCurrency(summary?.totalCostValue || 0)}</Text>
          </View>
          <View style={[styles.bifurcationCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Text style={[styles.bifurcationLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
            <Text style={[
              styles.bifurcationValue, 
              (summary?.totalGain || 0) >= 0 ? { color: theme.success } : { color: theme.danger }
            ]}>
              {(summary?.totalGain || 0) >= 0 ? '+' : ''}{formatCurrency(summary?.totalGain || 0)}
            </Text>
          </View>
        </View>

        <View style={[styles.taxBreakdownCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Text style={[styles.taxBreakdownTitle, { color: theme.text }]}>Tax Breakdown</Text>
          
          {(() => {
            const ltcg125 = (summary?.equityLTCG.gain || 0) + (summary?.hybridLTCG.gain || 0);
            const stcg20 = summary?.equitySTCG.gain || 0;
            const slabGains = (summary?.hybridSTCG.gain || 0) + (summary?.debtGains.gain || 0);
            
            return (
              <>
                <View style={[styles.taxRow, { borderBottomColor: theme.border }]}>
                  <View style={styles.taxRowLeft}>
                    <View style={[styles.categoryDot, { backgroundColor: theme.success }]} />
                    <View style={styles.taxLabelColumn}>
                      <Text style={[styles.taxRowLabel, { color: theme.text }]}>Gains Taxable @ 12.5% LTCG</Text>
                      <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>Equity + Hybrid LTCG</Text>
                    </View>
                  </View>
                  <View style={styles.taxRowRight}>
                    <Text style={[styles.taxRowValue, ltcg125 >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                      {formatCurrency(ltcg125)}
                    </Text>
                    {ltcg125 > 0 && (
                      <Text style={[styles.exemptionNote, { color: theme.textSecondary }]}>
                        ₹1.25L exempt
                      </Text>
                    )}
                  </View>
                </View>

                <View style={[styles.taxRow, { borderBottomColor: theme.border }]}>
                  <View style={styles.taxRowLeft}>
                    <View style={[styles.categoryDot, { backgroundColor: theme.primary }]} />
                    <View style={styles.taxLabelColumn}>
                      <Text style={[styles.taxRowLabel, { color: theme.text }]}>Gains Taxable @ 20% STCG</Text>
                      <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>Equity Short Term</Text>
                    </View>
                  </View>
                  <Text style={[styles.taxRowValue, stcg20 >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                    {formatCurrency(stcg20)}
                  </Text>
                </View>

                <View style={[styles.taxRow, { borderBottomColor: 'transparent' }]}>
                  <View style={styles.taxRowLeft}>
                    <View style={[styles.categoryDot, { backgroundColor: GOLDEN_COLOR }]} />
                    <View style={styles.taxLabelColumn}>
                      <Text style={[styles.taxRowLabel, { color: theme.text }]}>Gains to Add to Your Slab</Text>
                      <Text style={[styles.taxSubLabel, { color: theme.textSecondary }]}>Hybrid STCG + Debt Gains</Text>
                    </View>
                  </View>
                  <Text style={[styles.taxRowValue, slabGains >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                    {formatCurrency(slabGains)}
                  </Text>
                </View>
              </>
            );
          })()}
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
          <>
            {taxCategoryGroups.map((taxGroup) => (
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
                  const key = `${group.schemeId || group.schemeName}-${group.isin}-${group.taxCategory}`;
                  const isExpanded = expandedScheme === key;
                  
                  return (
                    <View key={key} style={[styles.schemeCard, styles.schemeCardNested, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                      <Pressable style={styles.schemeHeader} onPress={() => toggleSchemeExpand(key)}>
                        <View style={styles.schemeInfoFull}>
                          <View style={styles.schemeTopRow}>
                            <View style={styles.schemeNameRow}>
                              <View style={[styles.categoryIndicator, { backgroundColor: taxGroup.color }]} />
                              <Pressable onPress={() => handleSchemePress(group.schemeId, group.schemeName)} style={styles.schemeNamePress}>
                                <Text style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>{group.schemeName}</Text>
                              </Pressable>
                            </View>
                            <Feather name={isExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textSecondary} />
                          </View>
                          
                          <View style={styles.schemeMetaRow}>
                            <Text style={[styles.isinText, { color: theme.textSecondary }]}>ISIN: {group.isin || 'N/A'}</Text>
                            <Text style={[styles.metaSeparator, { color: theme.textSecondary }]}>|</Text>
                            <Text style={[styles.folioLabel, { color: theme.textSecondary }]}>Folio:</Text>
                            {group.folios.slice(0, 2).map((folio) => (
                              <Pressable 
                                key={folio} 
                                onPress={() => handleFolioPress(folio, group.schemeName)}
                                style={styles.folioChip}
                              >
                                <Text style={[styles.folioChipText, { color: theme.primary }]}>
                                  {folio}
                                </Text>
                              </Pressable>
                            ))}
                            {group.folios.length > 2 && (
                              <Text style={[styles.moreFolios, { color: theme.textSecondary }]}>
                                +{group.folios.length - 2} more
                              </Text>
                            )}
                          </View>

                          <View style={styles.schemeValuesRow}>
                            <View style={styles.schemeValueItem}>
                              <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Redeemed</Text>
                              <Text style={[styles.schemeRedeemed, { color: theme.text }]}>{formatCurrency(group.totalSale)}</Text>
                            </View>
                            <View style={styles.schemeValueItem}>
                              <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                              <Text style={[styles.schemeGain, group.totalGain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                                {group.totalGain >= 0 ? '+' : ''}{formatCurrency(group.totalGain)}
                              </Text>
                            </View>
                            <View style={styles.schemeValueItem}>
                              <Text style={[styles.schemeValueLabel, { color: theme.textSecondary }]}>Cost</Text>
                              <Text style={[styles.schemeCost, { color: theme.text }]}>{formatCurrency(group.totalCost)}</Text>
                            </View>
                          </View>
                        </View>
                      </Pressable>

                      {isExpanded && (
                        <View style={[styles.schemeDetails, { borderTopColor: theme.border }]}>
                          <View style={styles.schemeSummaryRow}>
                            <View style={styles.summaryItem}>
                              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Units Redeemed</Text>
                              <Text style={[styles.summaryValue, { color: theme.text }]}>{group.totalUnits.toFixed(3)}</Text>
                            </View>
                            <View style={styles.summaryItem}>
                              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Cost Value</Text>
                              <Text style={[styles.summaryValue, { color: theme.text }]}>{formatFullCurrency(group.totalCost)}</Text>
                            </View>
                            <View style={styles.summaryItem}>
                              <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Sale Value</Text>
                              <Text style={[styles.summaryValue, { color: theme.text }]}>{formatFullCurrency(group.totalSale)}</Text>
                            </View>
                          </View>

                          <Text style={[styles.transactionsLabel, { color: theme.textSecondary }]}>
                            {group.entries.length} Transaction{group.entries.length !== 1 ? 's' : ''}
                          </Text>

                          {group.entries.map((entry, idx) => (
                            <View key={`${entry.folio}-${entry.saleDate}-${idx}`} style={[styles.transactionRow, { borderBottomColor: theme.border }]}>
                              <View style={styles.transactionLeft}>
                                <View style={styles.transactionDates}>
                                  <Text style={[styles.dateText, { color: theme.text }]}>{entry.saleDate}</Text>
                                  <View style={[styles.gainTypeBadge, { backgroundColor: getGainTypeColor(entry.gainType) + '20' }]}>
                                    <Text style={[styles.gainTypeText, { color: getGainTypeColor(entry.gainType) }]}>{entry.gainType}</Text>
                                  </View>
                                </View>
                                <Pressable onPress={() => handleFolioPress(entry.folio, entry.schemeName)}>
                                  <Text style={[styles.folioLink, { color: theme.primary }]}>Folio: {entry.folio}</Text>
                                </Pressable>
                                <Text style={[styles.holdingText, { color: theme.textSecondary }]}>
                                  {entry.holdingPeriod} | {entry.units.toFixed(3)} units
                                </Text>
                              </View>
                              <View style={styles.transactionRight}>
                                <Text style={[styles.transactionValue, { color: theme.text }]}>{formatFullCurrency(entry.saleValue)}</Text>
                                <Text style={[styles.transactionGain, entry.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                                  {entry.gain >= 0 ? '+' : ''}{formatFullCurrency(entry.gain)}
                                </Text>
                                <Text style={[styles.taxRateNote, { color: theme.textSecondary }]}>{entry.taxRate}</Text>
                              </View>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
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
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: Spacing.md,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorText: {
    marginTop: Spacing.md,
    fontSize: 14,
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
  heroSubtext: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    marginTop: Spacing.xs,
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
  taxRateBadge: {
    marginLeft: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  taxRateText: {
    fontSize: 10,
    fontWeight: '600',
  },
  taxRowRight: {
    alignItems: 'flex-end',
  },
  taxRowValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  exemptionNote: {
    fontSize: 10,
    marginTop: 2,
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
    borderLeftWidth: 2,
  },
  schemeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  schemeInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  schemeInfoFull: {
    flex: 1,
  },
  schemeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  schemeMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 6,
    marginLeft: 12,
    gap: 6,
  },
  metaSeparator: {
    fontSize: 10,
    marginHorizontal: 4,
  },
  schemeNamePress: {
    flex: 1,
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
  schemeCost: {
    fontSize: 13,
    fontWeight: '500',
  },
  schemeNameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flex: 1,
  },
  categoryIndicator: {
    width: 4,
    height: 16,
    borderRadius: 2,
    marginRight: Spacing.sm,
    marginTop: 2,
  },
  schemeName: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  isinText: {
    fontSize: 10,
  },
  folioRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  folioChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: 'rgba(10, 77, 104, 0.08)',
  },
  folioChipText: {
    fontSize: 10,
    fontWeight: '500',
  },
  folioLabel: {
    fontSize: 10,
    marginRight: 4,
  },
  moreFolios: {
    fontSize: 10,
    alignSelf: 'center',
  },
  schemeValues: {
    alignItems: 'flex-end',
  },
  schemeRedeemed: {
    fontSize: 14,
    fontWeight: '600',
  },
  schemeGain: {
    fontSize: 12,
    marginTop: 2,
  },
  schemeDetails: {
    borderTopWidth: 1,
    padding: Spacing.md,
  },
  schemeSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  transactionsLabel: {
    fontSize: 11,
    marginBottom: Spacing.sm,
  },
  transactionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  transactionLeft: {
    flex: 1,
  },
  transactionDates: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '500',
  },
  gainTypeBadge: {
    paddingHorizontal: Spacing.xs,
    paddingVertical: 1,
    borderRadius: BorderRadius.sm,
  },
  gainTypeText: {
    fontSize: 9,
    fontWeight: '600',
  },
  folioLink: {
    fontSize: 11,
    marginTop: 2,
    textDecorationLine: 'underline',
  },
  holdingText: {
    fontSize: 10,
    marginTop: 2,
  },
  transactionRight: {
    alignItems: 'flex-end',
  },
  transactionValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  transactionGain: {
    fontSize: 11,
    marginTop: 2,
  },
  taxRateNote: {
    fontSize: 9,
    marginTop: 2,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  pageButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  pageButtonDisabled: {
    opacity: 0.5,
  },
  pageInfo: {
    fontSize: 14,
  },
});

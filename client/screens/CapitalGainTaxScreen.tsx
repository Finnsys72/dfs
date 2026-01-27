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
import { Colors, Spacing, BorderRadius } from '@/constants/theme';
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

const formatCurrency = (num: number): string => {
  if (num === 0) return "0";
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
  const options: string[] = ['all'];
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

const ITEMS_PER_PAGE = 25;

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
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'equity' | 'hybrid' | 'debt'>('all');
  const [selectedGainType, setSelectedGainType] = useState<'all' | 'STCG' | 'LTCG'>('all');
  const [data, setData] = useState<CapitalGainsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fyOptions = useMemo(() => generateFYOptions(), []);

  const fetchData = useCallback(async () => {
    if (!user) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const params = new URLSearchParams({
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
      });
      
      if (selectedMemberId) {
        params.append('invid', selectedMemberId);
      }
      if (groupId) {
        params.append('group_id', groupId);
      }
      
      const response = await fetch(`${getApiUrl()}/api/capital-gains?${params}`);
      if (!response.ok) throw new Error('Failed to fetch');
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

  const filteredEntries = useMemo(() => {
    if (!data?.entries) return [];
    return data.entries.filter(entry => {
      if (selectedCategory !== 'all' && entry.fundCategory !== selectedCategory) return false;
      if (selectedGainType !== 'all' && entry.gainType !== selectedGainType) return false;
      return true;
    });
  }, [data?.entries, selectedCategory, selectedGainType]);

  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredEntries.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredEntries, currentPage]);

  const totalPages = Math.ceil(filteredEntries.length / ITEMS_PER_PAGE);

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
      case 'hybrid': return theme.warning;
      case 'debt': return theme.textSecondary;
    }
  };

  const getGainTypeColor = (gainType: 'STCG' | 'LTCG') => {
    return gainType === 'LTCG' ? theme.success : theme.warning;
  };

  const renderSummaryCard = () => {
    if (!data?.summary) return null;
    const { summary } = data;

    return (
      <View style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Text style={[styles.summaryTitle, { color: theme.text }]}>Tax Summary</Text>
        
        {summary.equitySTCG.count > 0 && (
          <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
            <View style={styles.summaryLabel}>
              <View style={[styles.categoryDot, { backgroundColor: theme.primary }]} />
              <Text style={[styles.summaryText, { color: theme.text }]}>Equity STCG</Text>
              <Text style={[styles.taxRateBadge, { backgroundColor: theme.backgroundSecondary, color: theme.textSecondary }]}>@ 20%</Text>
            </View>
            <Text style={[styles.summaryValue, summary.equitySTCG.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary.equitySTCG.gain)}
            </Text>
          </View>
        )}

        {summary.equityLTCG.count > 0 && (
          <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
            <View style={styles.summaryLabel}>
              <View style={[styles.categoryDot, { backgroundColor: theme.primary }]} />
              <Text style={[styles.summaryText, { color: theme.text }]}>Equity LTCG</Text>
              <Text style={[styles.taxRateBadge, { backgroundColor: theme.backgroundSecondary, color: theme.textSecondary }]}>@ 12.5%</Text>
            </View>
            <View style={styles.ltcgDetails}>
              <Text style={[styles.summaryValue, summary.equityLTCG.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
                {formatCurrency(summary.equityLTCG.gain)}
              </Text>
              {summary.equityLTCG.gain > 0 && (
                <Text style={[styles.exemptionText, { color: theme.textSecondary }]}>
                  (Exemption: ₹1.25L, Taxable: {formatCurrency(summary.equityLTCG.taxableGain)})
                </Text>
              )}
            </View>
          </View>
        )}

        {summary.hybridSTCG.count > 0 && (
          <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
            <View style={styles.summaryLabel}>
              <View style={[styles.categoryDot, { backgroundColor: theme.warning }]} />
              <Text style={[styles.summaryText, { color: theme.text }]}>Hybrid STCG</Text>
              <Text style={[styles.taxRateBadge, { backgroundColor: theme.backgroundSecondary, color: theme.textSecondary }]}>Slab</Text>
            </View>
            <Text style={[styles.summaryValue, summary.hybridSTCG.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary.hybridSTCG.gain)}
            </Text>
          </View>
        )}

        {summary.hybridLTCG.count > 0 && (
          <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
            <View style={styles.summaryLabel}>
              <View style={[styles.categoryDot, { backgroundColor: theme.warning }]} />
              <Text style={[styles.summaryText, { color: theme.text }]}>Hybrid LTCG</Text>
              <Text style={[styles.taxRateBadge, { backgroundColor: theme.backgroundSecondary, color: theme.textSecondary }]}>@ 12.5%</Text>
            </View>
            <Text style={[styles.summaryValue, summary.hybridLTCG.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary.hybridLTCG.gain)}
            </Text>
          </View>
        )}

        {summary.debtGains.count > 0 && (
          <View style={[styles.summaryRow, { borderBottomColor: theme.border }]}>
            <View style={styles.summaryLabel}>
              <View style={[styles.categoryDot, { backgroundColor: theme.textSecondary }]} />
              <Text style={[styles.summaryText, { color: theme.text }]}>Debt Gains</Text>
              <Text style={[styles.taxRateBadge, { backgroundColor: theme.backgroundSecondary, color: theme.textSecondary }]}>Slab</Text>
            </View>
            <Text style={[styles.summaryValue, summary.debtGains.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
              {formatCurrency(summary.debtGains.gain)}
            </Text>
          </View>
        )}

        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { color: theme.text }]}>Total Capital Gain/Loss</Text>
          <Text style={[styles.totalValue, summary.totalGain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
            {formatCurrency(summary.totalGain)}
          </Text>
        </View>
      </View>
    );
  };

  const renderTransactionCard = (item: CapitalGainEntry, index: number) => (
    <View key={`${item.folio}-${item.saleDate}-${index}`} style={[styles.transactionCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.cardHeader}>
        <Pressable 
          style={styles.schemeNameContainer}
          onPress={() => handleSchemePress(item.schemeId, item.schemeName)}
        >
          <Text style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>{item.schemeName}</Text>
        </Pressable>
        <View style={styles.badges}>
          <View style={[styles.categoryBadge, { backgroundColor: getCategoryColor(item.fundCategory) + '20' }]}>
            <Text style={[styles.categoryBadgeText, { color: getCategoryColor(item.fundCategory) }]}>
              {item.fundCategory.toUpperCase()}
            </Text>
          </View>
          <View style={[styles.gainTypeBadge, { backgroundColor: getGainTypeColor(item.gainType) + '20' }]}>
            <Text style={[styles.gainTypeBadgeText, { color: getGainTypeColor(item.gainType) }]}>
              {item.gainType}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.isinRow}>
        <Text style={[styles.isinLabel, { color: theme.textSecondary }]}>ISIN:</Text>
        <Text style={[styles.isinValue, { color: theme.text }]}>{item.isin || 'N/A'}</Text>
        <Pressable onPress={() => handleFolioPress(item.folio, item.schemeName)}>
          <Text style={[styles.folioLink, { color: theme.primary }]}>Folio: {item.folio}</Text>
        </Pressable>
      </View>

      <View style={[styles.dateRow, { backgroundColor: theme.backgroundSecondary }]}>
        <View style={styles.dateItem}>
          <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>Purchase</Text>
          <Text style={[styles.dateValue, { color: theme.text }]}>{item.purchaseDate}</Text>
        </View>
        <Feather name="arrow-right" size={16} color={theme.textSecondary} />
        <View style={styles.dateItem}>
          <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>Sale</Text>
          <Text style={[styles.dateValue, { color: theme.text }]}>{item.saleDate}</Text>
        </View>
        <View style={[styles.holdingPeriod, { backgroundColor: theme.primary + '15' }]}>
          <Text style={[styles.holdingLabel, { color: theme.textSecondary }]}>Holding</Text>
          <Text style={[styles.holdingValue, { color: theme.primary }]}>{item.holdingPeriod}</Text>
        </View>
      </View>

      <View style={styles.valuesGrid}>
        <View style={styles.valueItem}>
          <Text style={[styles.valueLabel, { color: theme.textSecondary }]}>Units</Text>
          <Text style={[styles.valueText, { color: theme.text }]}>{item.units.toFixed(3)}</Text>
        </View>
        <View style={styles.valueItem}>
          <Text style={[styles.valueLabel, { color: theme.textSecondary }]}>Cost Value</Text>
          <Text style={[styles.valueText, { color: theme.text }]}>{formatFullCurrency(item.costValue)}</Text>
        </View>
        <View style={styles.valueItem}>
          <Text style={[styles.valueLabel, { color: theme.textSecondary }]}>Sale Value</Text>
          <Text style={[styles.valueText, { color: theme.text }]}>{formatFullCurrency(item.saleValue)}</Text>
        </View>
        <View style={styles.valueItem}>
          <Text style={[styles.valueLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
          <Text style={[styles.valueText, item.gain >= 0 ? { color: theme.success } : { color: theme.danger }]}>
            {formatFullCurrency(item.gain)}
          </Text>
        </View>
      </View>

      <View style={[styles.taxRow, { borderTopColor: theme.border }]}>
        <Text style={[styles.taxLabel, { color: theme.textSecondary }]}>Tax Rate:</Text>
        <Text style={[styles.taxValue, { color: theme.text }]}>{item.taxRate}</Text>
      </View>
    </View>
  );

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

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xl }]}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={fetchData} colors={[theme.primary]} />
        }
      >
        <Pressable style={[styles.fySelector, { backgroundColor: theme.cardBackground, borderColor: theme.border }]} onPress={() => setShowFYPicker(!showFYPicker)}>
          <Text style={[styles.fySelectorLabel, { color: theme.textSecondary }]}>Financial Year</Text>
          <View style={styles.fySelectorValue}>
            <Text style={[styles.fySelectorText, { color: theme.text }]}>
              {selectedFY === 'all' ? 'All Years' : `FY ${selectedFY}`}
            </Text>
            <Feather name={showFYPicker ? 'chevron-up' : 'chevron-down'} size={20} color={theme.primary} />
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
                  }}
                >
                  <Text style={[styles.fyOptionText, { color: theme.text }, selectedFY === fy && { color: theme.primary, fontWeight: '600' }]}>
                    {fy === 'all' ? 'All Years' : `FY ${fy}`}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {renderSummaryCard()}

        <View style={styles.filtersRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {(['all', 'equity', 'hybrid', 'debt'] as const).map(cat => (
              <Pressable
                key={cat}
                style={[styles.filterChip, { backgroundColor: theme.cardBackground, borderColor: theme.border }, selectedCategory === cat && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                onPress={() => { setSelectedCategory(cat); setCurrentPage(1); }}
              >
                <Text style={[styles.filterChipText, { color: theme.text }, selectedCategory === cat && { color: '#FFFFFF', fontWeight: '600' }]}>
                  {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
                </Text>
              </Pressable>
            ))}
            <View style={[styles.filterDivider, { backgroundColor: theme.border }]} />
            {(['all', 'STCG', 'LTCG'] as const).map(gt => (
              <Pressable
                key={gt}
                style={[styles.filterChip, { backgroundColor: theme.cardBackground, borderColor: theme.border }, selectedGainType === gt && { backgroundColor: theme.primary, borderColor: theme.primary }]}
                onPress={() => { setSelectedGainType(gt); setCurrentPage(1); }}
              >
                <Text style={[styles.filterChipText, { color: theme.text }, selectedGainType === gt && { color: '#FFFFFF', fontWeight: '600' }]}>
                  {gt === 'all' ? 'All Gains' : gt}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <Text style={[styles.transactionCount, { color: theme.textSecondary }]}>
          {filteredEntries.length} Transaction{filteredEntries.length !== 1 ? 's' : ''}
        </Text>

        {filteredEntries.length === 0 ? (
          <View style={styles.emptyState}>
            <Feather name="file-text" size={48} color={theme.textSecondary} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redemptions found for the selected period</Text>
          </View>
        ) : (
          <>
            {paginatedEntries.map((entry, index) => renderTransactionCard(entry, index))}

            {totalPages > 1 && (
              <View style={styles.pagination}>
                <Pressable
                  style={[styles.pageButton, { backgroundColor: theme.cardBackground, borderColor: theme.border }, currentPage === 1 && styles.pageButtonDisabled]}
                  onPress={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <Feather name="chevron-left" size={20} color={currentPage === 1 ? theme.textSecondary : theme.primary} />
                </Pressable>
                <Text style={[styles.pageInfo, { color: theme.text }]}>
                  Page {currentPage} of {totalPages}
                </Text>
                <Pressable
                  style={[styles.pageButton, { backgroundColor: theme.cardBackground, borderColor: theme.border }, currentPage === totalPages && styles.pageButtonDisabled]}
                  onPress={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  <Feather name="chevron-right" size={20} color={currentPage === totalPages ? theme.textSecondary : theme.primary} />
                </Pressable>
              </View>
            )}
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
  fySelectorLabel: {
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  fySelectorValue: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  summaryCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  summaryLabel: {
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
  summaryText: {
    fontSize: 14,
  },
  taxRateBadge: {
    fontSize: 10,
    marginLeft: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  ltcgDetails: {
    alignItems: 'flex-end',
  },
  exemptionText: {
    fontSize: 10,
    marginTop: 2,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.md,
    marginTop: Spacing.sm,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  totalValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  filtersRow: {
    marginBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.sm,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 12,
  },
  filterDivider: {
    width: 1,
    height: 24,
    marginHorizontal: Spacing.sm,
  },
  transactionCount: {
    fontSize: 12,
    marginBottom: Spacing.md,
  },
  transactionCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
  },
  cardHeader: {
    marginBottom: Spacing.sm,
  },
  schemeNameContainer: {
    marginBottom: Spacing.xs,
  },
  schemeName: {
    fontSize: 14,
    fontWeight: '600',
  },
  badges: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  categoryBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  categoryBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  gainTypeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  gainTypeBadgeText: {
    fontSize: 10,
    fontWeight: '600',
  },
  isinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    flexWrap: 'wrap',
  },
  isinLabel: {
    fontSize: 11,
  },
  isinValue: {
    fontSize: 11,
    fontFamily: 'monospace',
    marginLeft: Spacing.xs,
    marginRight: Spacing.md,
  },
  folioLink: {
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  dateItem: {
    alignItems: 'center',
  },
  dateLabel: {
    fontSize: 10,
  },
  dateValue: {
    fontSize: 12,
    fontWeight: '600',
  },
  holdingPeriod: {
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  holdingLabel: {
    fontSize: 10,
  },
  holdingValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  valuesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: Spacing.sm,
  },
  valueItem: {
    width: '50%',
    paddingVertical: Spacing.xs,
  },
  valueLabel: {
    fontSize: 10,
  },
  valueText: {
    fontSize: 12,
    fontWeight: '600',
  },
  taxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
  taxLabel: {
    fontSize: 12,
  },
  taxValue: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: Spacing.xs,
  },
  emptyState: {
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyText: {
    fontSize: 14,
    marginTop: Spacing.md,
    textAlign: 'center',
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

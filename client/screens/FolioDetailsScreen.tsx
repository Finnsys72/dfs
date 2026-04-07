import React, { useState, useMemo, useLayoutEffect } from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Modal, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/lib/format-currency";

type Holding = {
  folio?: string;
  schemename?: string;
  schemeid?: string;
  amc_name?: string;
  amc?: string;
  assettype?: string;
  schemetype?: string;
  pur?: string;
  cval?: string;
  pl?: string;
  abs?: string;
  xirr?: string;
  balunits?: number;
  currnav?: string;
  sip?: string;
  stp?: string;
  swp?: string;
  days?: number;
  stdt?: string;
  invid?: string;
  invname?: string;
  red?: string;
  divr?: string;
  divp?: string;
  sout?: string;
  status?: string;
};

function isTruthyFlag(val: any): boolean {
  if (val === true || val === 1) return true;
  const s = String(val || '').toLowerCase();
  return s === 'y' || s === 'yes' || s === 'true' || s === '1';
}

function getFolioTags(holding: Holding): string[] {
  const tags: string[] = [];
  if (isTruthyFlag(holding.sip)) tags.push('SIP');
  if (isTruthyFlag(holding.stp)) tags.push('STP');
  if (isTruthyFlag(holding.swp)) tags.push('SWP');
  return tags;
}

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

const SIP_FREQUENCIES = [
  { label: 'Monthly', code: 'OM' },
  { label: 'Quarterly', code: 'OQ' },
  { label: 'Weekly', code: 'OW' },
  { label: 'Half Yearly', code: 'OH' },
  { label: 'Yearly', code: 'OY' },
];

function formatDateForSIP(date: Date): string {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

function getMinStartDate(): Date {
  const date = new Date();
  date.setDate(date.getDate() + 30);
  return date;
}

function getDefaultEndDate(): Date {
  return new Date(2099, 11, 31);
}

interface FolioCardProps {
  holding: Holding & { status?: string };
  userCredentials: { login: string; pwd: string } | null;
  selectedMemberId: string | null;
  onFolioPress: () => void;
}

function FolioCard({ holding, userCredentials, selectedMemberId, onFolioPress }: FolioCardProps) {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const navigation = useNavigation<any>();
  
  const [showCartModal, setShowCartModal] = useState(false);
  const [showAmountModal, setShowAmountModal] = useState(false);
  const [investmentType, setInvestmentType] = useState<'lumpsum' | 'sip' | null>(null);
  const [amount, setAmount] = useState('');
  const [sipAmount, setSipAmount] = useState('');
  const [sipStartDate, setSipStartDate] = useState(formatDateForSIP(getMinStartDate()));
  const [sipEndDate, setSipEndDate] = useState(formatDateForSIP(getDefaultEndDate()));
  const [sipFrequency, setSipFrequency] = useState('OM');
  const [sipDebitDay, setSipDebitDay] = useState('1');
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState(false);
  const [showCostModal, setShowCostModal] = useState(false);

  const isRedeemed = holding.status === 'redeemed';
  const currentValue = parseNumber(holding.cval);
  const purValue = parseNumber(holding.pur);
  const redValue = parseNumber(holding.red);
  const divrValue = parseNumber(holding.divr);
  const divpValue = parseNumber(holding.divp);
  const costValue = (purValue + divrValue) - (redValue + divpValue);
  const pl = isRedeemed ? (redValue - purValue) : parseNumber(holding.pl);
  const isPositive = pl >= 0;
  
  const handleCartPress = () => {
    setShowCartModal(true);
  };

  const handleSchemePress = () => {
    if (holding.schemeid) {
      navigation.navigate('SchemeDetails', { schmId: holding.schemeid });
    }
  };
  
  const handleSelectType = (type: 'lumpsum' | 'sip') => {
    setInvestmentType(type);
    setShowCartModal(false);
    setAmount('');
    setSipAmount('');
    setAddError(null);
    setAddSuccess(false);
    setShowAmountModal(true);
  };
  
  const validateAmount = (): boolean => {
    const amountNum = parseFloat(amount.replace(/,/g, ''));
    
    if (investmentType === 'lumpsum') {
      if (isNaN(amountNum) || amountNum < 5000) {
        setAddError('Minimum Lumpsum amount is ₹5,000');
        return false;
      }
    } else {
      if (isNaN(amountNum) || amountNum < 1000) {
        setAddError('Minimum Initial Purchase amount is ₹1,000');
        return false;
      }
      const sipAmountNum = parseFloat(sipAmount.replace(/,/g, ''));
      if (isNaN(sipAmountNum) || sipAmountNum < 500) {
        setAddError('Minimum SIP Installment amount is ₹500');
        return false;
      }
    }
    return true;
  };
  
  const handleAddToCart = async () => {
    if (!userCredentials) {
      setAddError('Please login to add items to cart');
      return;
    }
    
    if (!validateAmount()) return;
    
    setIsAdding(true);
    setAddError(null);
    
    try {
      const baseUrl = getApiUrl();
      const schemeUrl = new URL("/api/screener/finnsys-scheme-by-name", baseUrl);
      schemeUrl.searchParams.set("schemeName", holding.schemename || '');
      
      const schemeResponse = await fetch(schemeUrl.toString());
      const schemeData = await schemeResponse.json();
      
      if (!schemeData.success || !schemeData.data) {
        setAddError("Oops! It seems this scheme is not yet in our distribution list. No worry - We will get back to you soon to activate this scheme for your transaction");
        setIsAdding(false);
        return;
      }
      
      const scheme = schemeData.data;
      const invId = holding.invid || selectedMemberId;
      
      if (investmentType === 'lumpsum') {
        const response = await fetch(new URL("/api/cart/add", baseUrl).toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            login: userCredentials.login,
            pwd: userCredentials.pwd,
            invid: invId,
            sub_txn_type: 'A',
            amc_code: scheme.amcCode || '',
            amc_name: scheme.amcName || holding.amc_name || '',
            prod_code: scheme.schemeCode,
            prod_name: scheme.schemeName || holding.schemename,
            txn_amount: parseFloat(amount.replace(/,/g, '')),
          }),
        });
        
        const data = await response.json();
        if (data.success) {
          setAddSuccess(true);
          queryClient.invalidateQueries({ queryKey: ['/api/cart'] });
          setTimeout(() => {
            setShowAmountModal(false);
            setAddSuccess(false);
          }, 1500);
        } else {
          setAddError(data.message || 'Failed to add to cart');
        }
      } else {
        const response = await fetch(new URL("/api/cart/add-sip", baseUrl).toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            login: userCredentials.login,
            pwd: userCredentials.pwd,
            invid: invId,
            sub_txn_type: 'N',
            amc_code: scheme.amcCode || '',
            amc_name: scheme.amcName || holding.amc_name || '',
            prod_code: scheme.schemeCode,
            prod_name: scheme.schemeName || holding.schemename,
            txn_amount: parseFloat(amount.replace(/,/g, '')),
            sip_amt: parseFloat(sipAmount.replace(/,/g, '')),
            sip_st_date: sipStartDate,
            sip_en_date: sipEndDate,
            sip_freq: sipFrequency,
            sip_day: parseInt(sipDebitDay),
          }),
        });
        
        const data = await response.json();
        if (data.success) {
          setAddSuccess(true);
          queryClient.invalidateQueries({ queryKey: ['/api/cart'] });
          setTimeout(() => {
            setShowAmountModal(false);
            setAddSuccess(false);
          }, 1500);
        } else {
          setAddError(data.message || 'Failed to add SIP to cart');
        }
      }
    } catch (error) {
      setAddError('Failed to add to cart. Please try again.');
    } finally {
      setIsAdding(false);
    }
  };

  return (
    <>
      <View style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.folioHeader}>
          <Pressable 
            onPress={handleSchemePress} 
            style={({ pressed }) => [styles.schemeNamePressable, pressed && { opacity: 0.7 }]}
          >
            <View style={styles.schemeNameRow}>
              <ThemedText style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>
                {holding.schemename}
              </ThemedText>
              <Feather name="chevron-right" size={16} color={theme.primary} style={{ marginLeft: 4 }} />
            </View>
            {getFolioTags(holding).length > 0 ? (
              <View style={styles.tagsRow}>
                {getFolioTags(holding).map((tag) => (
                  <View key={tag} style={[styles.tagBadge, { 
                    backgroundColor: tag === 'SIP' ? '#E8F5E9' : tag === 'STP' ? '#E3F2FD' : '#FFF3E0',
                    borderColor: tag === 'SIP' ? '#4CAF50' : tag === 'STP' ? '#1976D2' : '#E65100',
                  }]}>
                    <ThemedText style={[styles.tagBadgeText, { 
                      color: tag === 'SIP' ? '#2E7D32' : tag === 'STP' ? '#1565C0' : '#BF360C',
                    }]}>
                      {tag}
                    </ThemedText>
                  </View>
                ))}
              </View>
            ) : null}
          </Pressable>
          {isRedeemed ? (
            <View style={[styles.redeemedBadge, { backgroundColor: '#FFF3E0', borderColor: '#E65100' }]}>
              <ThemedText style={{ fontSize: 11, fontWeight: '600', color: '#BF360C' }}>Redeemed</ThemedText>
            </View>
          ) : (
            <Pressable onPress={handleCartPress} style={styles.cartIconButton}>
              <Feather name="shopping-cart" size={20} color={theme.primary} />
            </Pressable>
          )}
        </View>
        
        <View style={styles.assetFolioRow}>
          <ThemedText style={[styles.assetTypeLabel, { color: theme.text }]}>
            {holding.assettype || 'Other'} - {holding.schemetype ? holding.schemetype.replace(/^MF-/i, '').replace(/-/g, ' ') : ''}
          </ThemedText>
          <Pressable onPress={onFolioPress} style={styles.folioLinkButton}>
            <ThemedText style={[styles.folioLabel, { color: theme.primary }]}>
              Folio: {holding.folio}
            </ThemedText>
            <Feather name="chevron-right" size={16} color={theme.primary} />
          </Pressable>
        </View>
        
        <View style={[styles.divider, { backgroundColor: theme.border }]} />
        
        <View style={styles.metricsRow}>
          <View style={styles.metricItemHalf}>
            <Pressable onPress={() => setShowCostModal(true)} style={styles.metricLabelRow}>
              <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
                {isRedeemed ? 'Invested' : 'Cost Value'}
              </ThemedText>
              <Feather name="info" size={13} color={theme.textSecondary} style={{ marginLeft: 4 }} />
            </Pressable>
            <ThemedText style={[styles.metricValue, { color: theme.text }]}>
              {isRedeemed ? formatCurrency(purValue) : formatCurrency(costValue)}
            </ThemedText>
          </View>
          <View style={styles.metricItemHalf}>
            <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
              {isRedeemed ? 'Redeemed' : 'Current Value'}
            </ThemedText>
            <ThemedText style={[styles.metricValue, { color: theme.text }]}>
              {isRedeemed ? formatCurrency(redValue) : formatCurrency(currentValue)}
            </ThemedText>
          </View>
        </View>
        <View style={styles.metricsRow}>
          <View style={styles.metricItemHalf}>
            <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
              Gain/Loss
            </ThemedText>
            <ThemedText style={[styles.metricValue, { color: isPositive ? theme.success : theme.danger }]}>
              {formatCurrency(pl)}
            </ThemedText>
          </View>
          <View style={styles.metricItemHalf}>
            <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
              Abs. Return
            </ThemedText>
            <ThemedText style={[styles.metricValue, { color: parseNumber(holding.abs) >= 0 ? theme.success : theme.danger }]}>
              {holding.abs || '-'}
            </ThemedText>
          </View>
        </View>
        {holding.xirr ? (
          <View style={[styles.xirrRow, { backgroundColor: theme.backgroundSecondary }]}>
            <Feather name="trending-up" size={14} color={theme.primary} />
            <ThemedText style={[styles.xirrLabel, { color: theme.textSecondary }]}>XIRR (Since Inception)</ThemedText>
            <ThemedText style={[styles.xirrValue, { color: parseNumber(holding.xirr) >= 0 ? theme.success : theme.danger }]}>
              {parseNumber(holding.xirr).toFixed(2)}%
            </ThemedText>
          </View>
        ) : null}
        
        <View style={[styles.folioAgeRow, { backgroundColor: theme.backgroundSecondary }]}>
          <Feather name="calendar" size={16} color={theme.primary} />
          <ThemedText style={[styles.folioAgeText, { color: theme.text }]}>
            Age of this Folio: {holding.days ? (holding.days / 365).toFixed(2) : '0.00'} Yrs
          </ThemedText>
        </View>
      </View>
      
      <Modal visible={showCartModal} transparent animationType="fade" onRequestClose={() => setShowCartModal(false)}>
        <Pressable style={styles.cartModalOverlay} onPress={() => setShowCartModal(false)}>
          <Pressable style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]} onPress={(e) => e.stopPropagation()}>
            <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
              <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>
                Add to Cart
              </ThemedText>
              <Pressable onPress={() => setShowCartModal(false)}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
            <View style={styles.cartModalOptions}>
              <Pressable 
                style={[styles.cartModalOption, { borderColor: theme.primary, backgroundColor: theme.primary }]}
                onPress={() => handleSelectType('lumpsum')}
              >
                <ThemedText style={{ fontSize: 28, fontWeight: "700", color: "#FFFFFF" }}>₹</ThemedText>
                <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>
                  Lumpsum
                </ThemedText>
              </Pressable>
              <Pressable 
                style={[styles.cartModalOption, { borderColor: theme.success, backgroundColor: theme.success }]}
                onPress={() => handleSelectType('sip')}
              >
                <Feather name="repeat" size={28} color="#FFFFFF" />
                <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>
                  SIP
                </ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      
      <Modal visible={showAmountModal} transparent animationType="fade" onRequestClose={() => setShowAmountModal(false)}>
        <Pressable style={styles.cartModalOverlay} onPress={() => setShowAmountModal(false)}>
          <Pressable style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]} onPress={(e) => e.stopPropagation()}>
            <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
              <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>
                {investmentType === 'lumpsum' ? 'Lumpsum Investment' : 'SIP Investment'}
              </ThemedText>
              <Pressable onPress={() => setShowAmountModal(false)}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
            
            <ScrollView style={styles.sipModalScrollView}>
              <View style={styles.amountModalBody}>
                <ThemedText style={[styles.amountSchemeText, { color: theme.textSecondary }]} numberOfLines={2}>
                  {holding.schemename}
                </ThemedText>
                
                <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>
                  {investmentType === 'lumpsum' ? 'Investment Amount (Min ₹5,000)' : 'Initial Purchase Amount (Min ₹1,000)'}
                </ThemedText>
                <View style={styles.amountInputContainer}>
                  <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                  <TextInput
                    style={[styles.amountInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="numeric"
                    placeholder={investmentType === 'lumpsum' ? "5000" : "1000"}
                    placeholderTextColor={theme.textTertiary}
                  />
                </View>
                
                {investmentType === 'sip' && (
                  <>
                    <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>
                      SIP Installment Amount (Min ₹500)
                    </ThemedText>
                    <View style={styles.amountInputContainer}>
                      <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                      <TextInput
                        style={[styles.amountInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                        value={sipAmount}
                        onChangeText={setSipAmount}
                        keyboardType="numeric"
                        placeholder="500"
                        placeholderTextColor={theme.textTertiary}
                      />
                    </View>
                    
                    <View style={styles.sipDateRow}>
                      <View style={styles.sipDateField}>
                        <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Start Date</ThemedText>
                        <TextInput
                          style={[styles.sipDateInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                          value={sipStartDate}
                          onChangeText={setSipStartDate}
                          placeholder="DD/MM/YYYY"
                          placeholderTextColor={theme.textTertiary}
                        />
                      </View>
                      <View style={styles.sipDateField}>
                        <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>End Date</ThemedText>
                        <TextInput
                          style={[styles.sipDateInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                          value={sipEndDate}
                          onChangeText={setSipEndDate}
                          placeholder="DD/MM/YYYY"
                          placeholderTextColor={theme.textTertiary}
                        />
                      </View>
                    </View>
                    
                    <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Frequency</ThemedText>
                    <View style={styles.sipFreqPicker}>
                      {SIP_FREQUENCIES.map((freq) => (
                        <Pressable
                          key={freq.code}
                          style={[
                            styles.sipFreqOption,
                            sipFrequency === freq.code && { backgroundColor: theme.primary, borderColor: theme.primary },
                          ]}
                          onPress={() => setSipFrequency(freq.code)}
                        >
                          <ThemedText style={[
                            styles.sipFreqText,
                            { color: sipFrequency === freq.code ? '#fff' : theme.text }
                          ]}>
                            {freq.label}
                          </ThemedText>
                        </Pressable>
                      ))}
                    </View>
                    
                    <View style={styles.sipDayContainer}>
                      <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Debit Day (1-31)</ThemedText>
                      <TextInput
                        style={[styles.sipDayInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                        value={sipDebitDay}
                        onChangeText={(text) => {
                          const num = parseInt(text);
                          if (!text || (num >= 1 && num <= 31)) {
                            setSipDebitDay(text);
                          }
                        }}
                        keyboardType="numeric"
                        maxLength={2}
                      />
                    </View>
                  </>
                )}
                
                {addError ? (
                  <View style={[styles.errorBox, { backgroundColor: theme.danger + '15', borderColor: theme.danger }]}>
                    <Feather name="alert-circle" size={16} color={theme.danger} />
                    <ThemedText style={[styles.errorText, { color: theme.danger }]}>{addError}</ThemedText>
                  </View>
                ) : null}
                
                {addSuccess ? (
                  <View style={[styles.errorBox, { backgroundColor: theme.success + '15', borderColor: theme.success }]}>
                    <Feather name="check-circle" size={16} color={theme.success} />
                    <ThemedText style={[styles.errorText, { color: theme.success }]}>Added to cart successfully!</ThemedText>
                  </View>
                ) : null}
                
                <Pressable
                  style={[styles.addToCartButton, { backgroundColor: isAdding ? theme.textTertiary : theme.primary }]}
                  onPress={handleAddToCart}
                  disabled={isAdding || addSuccess}
                >
                  {isAdding ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <ThemedText style={styles.addToCartButtonText}>
                      Add to Cart
                    </ThemedText>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={showCostModal} transparent animationType="fade" onRequestClose={() => setShowCostModal(false)}>
        <Pressable style={styles.cartModalOverlay} onPress={() => setShowCostModal(false)}>
          <Pressable style={[styles.costModalContent, { backgroundColor: theme.cardBackground }]} onPress={(e) => e.stopPropagation()}>
            <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
              <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>
                Cost Breakdown
              </ThemedText>
              <Pressable onPress={() => setShowCostModal(false)}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
            <View style={styles.costFormulaSection}>
              <ThemedText style={[styles.costFormulaTitle, { color: theme.primary }]}>
                Cost = (Purchase + Div. Reinvested) - (Redemption + Div. Payout)
              </ThemedText>
              <View style={[styles.costDivider, { backgroundColor: theme.border }]} />
              <View style={styles.costRow}>
                <ThemedText style={[styles.costLabel, { color: theme.text }]}>Purchase (pur)</ThemedText>
                <ThemedText style={[styles.costAmount, { color: theme.text }]}>{formatCurrency(purValue)}</ThemedText>
              </View>
              <View style={styles.costRow}>
                <ThemedText style={[styles.costLabel, { color: '#22C55E' }]}>+ Div. Reinvested (divr)</ThemedText>
                <ThemedText style={[styles.costAmount, { color: '#22C55E' }]}>{formatCurrency(divrValue)}</ThemedText>
              </View>
              <View style={styles.costRow}>
                <ThemedText style={[styles.costLabel, { color: theme.danger }]}>- Redemption (red)</ThemedText>
                <ThemedText style={[styles.costAmount, { color: theme.danger }]}>{formatCurrency(redValue)}</ThemedText>
              </View>
              <View style={styles.costRow}>
                <ThemedText style={[styles.costLabel, { color: theme.danger }]}>- Div. Payout (divp)</ThemedText>
                <ThemedText style={[styles.costAmount, { color: theme.danger }]}>{formatCurrency(divpValue)}</ThemedText>
              </View>
              <View style={[styles.costDivider, { backgroundColor: theme.border }]} />
              <View style={styles.costRow}>
                <ThemedText style={[styles.costTotalLabel, { color: theme.primary }]}>Net Cost</ThemedText>
                <ThemedText style={[styles.costTotalAmount, { color: theme.primary }]}>{formatCurrency(costValue)}</ThemedText>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

type FolioFilter = 'active' | 'redeemed' | 'all';
const FOLIO_FILTER_OPTIONS: { value: FolioFilter; label: string }[] = [
  { value: 'active', label: 'Active Folios' },
  { value: 'redeemed', label: 'Redeemed Folios' },
  { value: 'all', label: 'All Folios' },
];

export default function FolioDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId, selectedMemberName } = useFamily();
  const navigation = useNavigation<any>();
  const [folioFilter, setFolioFilter] = useState<FolioFilter>('active');
  const [showFilterPicker, setShowFilterPicker] = useState(false);

  const { data, isLoading, isError } = useQuery<{ holdings: (Holding & { status?: string })[] }>({
    queryKey: ['/api/all-folios', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/all-folios", baseUrl);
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
        throw new Error("Failed to fetch folios");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
  });

  const allHoldings = data?.holdings || [];

  const filteredHoldings = useMemo(() => {
    switch (folioFilter) {
      case 'active':
        return allHoldings.filter(h => h.status === 'active');
      case 'redeemed':
        return allHoldings.filter(h => h.status === 'redeemed');
      case 'all':
        return allHoldings;
    }
  }, [allHoldings, folioFilter]);

  const currentFilterLabel = FOLIO_FILTER_OPTIONS.find(o => o.value === folioFilter)?.label || 'Active Folios';

  useLayoutEffect(() => {
    const nameLabel = selectedMemberName && selectedMemberName !== "All Members" ? ` : ${selectedMemberName}` : "";
    navigation.setOptions({
      headerTitle: `${currentFilterLabel} (${filteredHoldings.length})${nameLabel}`,
    });
  }, [navigation, filteredHoldings.length, selectedMemberName, currentFilterLabel]);

  const userCredentials = user?.usr && user?.pwd ? { login: user.usr, pwd: user.pwd } : null;
  const effectiveMemberId = selectedMemberId !== null && selectedMemberId !== 0 ? String(selectedMemberId) : user?.invid ? String(user.invid) : null;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Spacing.sm,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
    >
      <Pressable
        style={[styles.filterDropdown, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
        onPress={() => setShowFilterPicker(true)}
      >
        <Feather name="filter" size={16} color={theme.primary} />
        <ThemedText style={[styles.filterDropdownText, { color: theme.text }]}>
          {currentFilterLabel}
        </ThemedText>
        <Feather name="chevron-down" size={18} color={theme.textSecondary} />
      </Pressable>

      <Modal
        visible={showFilterPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFilterPicker(false)}
      >
        <Pressable
          style={styles.filterModalOverlay}
          onPress={() => setShowFilterPicker(false)}
        >
          <View style={[styles.filterPickerContainer, { backgroundColor: theme.cardBackground }]}>
            {FOLIO_FILTER_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                style={({ pressed }) => [
                  styles.filterPickerOption,
                  { backgroundColor: pressed ? theme.backgroundSecondary : 'transparent' },
                  folioFilter === option.value ? { backgroundColor: theme.backgroundSecondary } : undefined,
                ]}
                onPress={() => {
                  setFolioFilter(option.value);
                  setShowFilterPicker(false);
                }}
              >
                <ThemedText style={[
                  styles.filterPickerOptionText,
                  { color: folioFilter === option.value ? theme.primary : theme.text }
                ]}>
                  {option.label}
                </ThemedText>
                {folioFilter === option.value ? (
                  <Feather name="check" size={18} color={theme.primary} />
                ) : null}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading folios...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load folios
          </ThemedText>
        </View>
      ) : filteredHoldings.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="folder" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            {folioFilter === 'redeemed' ? 'No redeemed folios found' : folioFilter === 'active' ? 'No active folios found' : 'No folios found'}
          </ThemedText>
        </View>
      ) : (
        filteredHoldings.map((holding, index) => (
          <FolioCard
            key={`${holding.folio}-${index}`}
            holding={holding}
            userCredentials={userCredentials}
            selectedMemberId={effectiveMemberId}
            onFolioPress={() => navigation.navigate('SOADetails', { 
              folio: holding.folio, 
              schemeName: holding.schemename,
              costValue: holding.pur,
              currentValue: holding.cval
            })}
          />
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  redeemedBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  filterDropdown: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  filterDropdownText: {
    ...Typography.body,
    fontWeight: "500",
  },
  filterModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  filterPickerContainer: {
    width: "80%",
    borderRadius: BorderRadius.lg,
    overflow: "hidden",
    paddingVertical: Spacing.sm,
  },
  filterPickerOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  filterPickerOptionText: {
    ...Typography.body,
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
  emptyState: {
    padding: Spacing["3xl"],
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
    gap: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    textAlign: "center",
  },
  folioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  folioHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  cartIconButton: {
    padding: Spacing.xs,
  },
  schemeName: {
    ...Typography.body,
    fontWeight: "600",
    flex: 1,
  },
  schemeTagsDescription: {
    ...Typography.caption,
    marginTop: 2,
  },
  tagsRow: {
    flexDirection: 'row' as const,
    gap: 6,
    marginTop: 4,
  },
  tagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  tagBadgeText: {
    fontSize: 10,
    fontWeight: '700' as const,
  },
  schemeNamePressable: {
    flex: 1,
  },
  schemeNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  assetBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  assetBadgeText: {
    ...Typography.small,
    fontWeight: "500",
  },
  folioRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  assetFolioRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Spacing.xs,
  },
  folioLinkButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  folioLabel: {
    ...Typography.small,
  },
  assetTypeRow: {
    marginTop: Spacing.xs,
  },
  assetTypeLabel: {
    ...Typography.small,
  },
  folioWithTags: {
    flexDirection: "column",
    gap: Spacing.xs,
  },
  folioTagsRow: {
    flexDirection: "row",
    gap: Spacing.xs,
  },
  folioTag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
  },
  folioTagText: {
    fontSize: 10,
    fontWeight: "600",
  },
  divider: {
    height: 1,
    marginVertical: Spacing.xs,
  },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  metricItemHalf: {
    alignItems: "center",
    width: "48%",
  },
  metricLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  metricValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  folioAgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  folioAgeText: {
    ...Typography.body,
    fontWeight: "600",
  },
  cartModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  cartModalContent: {
    width: "100%",
    maxWidth: 400,
    borderRadius: BorderRadius.md,
    maxHeight: "80%",
  },
  cartModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  cartModalTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  cartModalOptions: {
    flexDirection: "row",
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  cartModalOption: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  cartModalOptionText: {
    fontSize: 14,
    fontWeight: "600",
  },
  sipModalScrollView: {
    maxHeight: 450,
  },
  amountModalBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  amountSchemeText: {
    fontSize: 14,
    textAlign: "center",
  },
  sipFieldLabel: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: Spacing.xs,
  },
  amountInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  amountPrefix: {
    fontSize: 20,
    fontWeight: "600",
  },
  amountInput: {
    flex: 1,
    height: 48,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: 18,
  },
  sipDateRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  sipDateField: {
    flex: 1,
  },
  sipDateInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
    marginTop: Spacing.xs,
  },
  sipFreqPicker: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: Spacing.xs,
  },
  sipFreqOption: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },
  sipFreqText: {
    fontSize: 12,
    fontWeight: "500",
  },
  sipDayContainer: {
    marginTop: Spacing.xs,
  },
  sipDayInput: {
    width: 80,
    height: 44,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    fontSize: 16,
    textAlign: "center",
    marginTop: Spacing.xs,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
  },
  addToCartButton: {
    height: 48,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  addToCartButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  xirrRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.xs,
    gap: Spacing.sm,
  },
  xirrLabel: {
    fontSize: 13,
    flex: 1,
  },
  xirrValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  metricLabelRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  costModalContent: {
    width: "100%",
    maxWidth: 380,
    borderRadius: BorderRadius.md,
    overflow: "hidden",
  },
  costFormulaSection: {
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  costFormulaTitle: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  costDivider: {
    height: 1,
    marginVertical: Spacing.xs,
  },
  costRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  costLabel: {
    fontSize: 14,
  },
  costAmount: {
    fontSize: 14,
    fontWeight: "500",
  },
  costTotalLabel: {
    fontSize: 15,
    fontWeight: "700",
  },
  costTotalAmount: {
    fontSize: 15,
    fontWeight: "700",
  },
});

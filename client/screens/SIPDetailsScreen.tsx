import React, { useState, useMemo, useEffect, useLayoutEffect } from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, TextInput, Pressable, Modal, TouchableWithoutFeedback } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import { formatCurrency } from "@/lib/format-currency";

type SIPData = {
  invname?: string;
  amc_id?: string;
  amc?: string;
  scheme_id?: string;
  scheme_name?: string;
  folio?: string;
  actualfolio?: string;
  asset_type?: string;
  scheme_type?: string;
  status?: string;
  bank_ac_no?: string;
  bank_name?: string;
  start_date?: string;
  debit_day?: string;
  installment?: string;
  tot_inst?: string;
  balunits?: string;
  currval?: string;
  xirr?: string;
};

const CHART_COLORS = ['#0A4D68', '#00C896', '#127BA3', '#8B5CF6', '#EC4899', '#F59E0B', '#10B981', '#6366F1'];

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function parseInstallmentSum(raw: string | number | undefined): number {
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
}

function HorizontalBarChart({ data, title }: { data: { name: string; value: number; color: string }[]; title: string }) {
  const { theme } = useTheme();
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return null;

  const sortedData = [...data].sort((a, b) => b.value - a.value).slice(0, 5);

  return (
    <View style={styles.barChartContainer}>
      <ThemedText style={[styles.chartTitle, { color: theme.text }]}>{title}</ThemedText>
      <View style={styles.barsContainer}>
        {sortedData.map((item, index) => {
          const percentage = (item.value / total) * 100;
          return (
            <View key={index} style={styles.barRow}>
              <View style={styles.barLabelRow}>
                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                <ThemedText style={[styles.barLabel, { color: theme.text }]} numberOfLines={1}>
                  {item.name}
                </ThemedText>
                <ThemedText style={[styles.barPercentage, { color: theme.textSecondary }]}>
                  {percentage.toFixed(0)}%
                </ThemedText>
              </View>
              <View style={[styles.barTrack, { backgroundColor: theme.backgroundSecondary }]}>
                <View 
                  style={[
                    styles.barFill, 
                    { backgroundColor: item.color, width: `${percentage}%` }
                  ]} 
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function FilterPill({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      style={[
        styles.filterPill,
        { 
          backgroundColor: selected ? theme.primary : theme.backgroundSecondary,
          borderColor: selected ? theme.primary : theme.border,
        }
      ]}
      onPress={onPress}
    >
      <ThemedText style={[styles.filterPillText, { color: selected ? '#FFFFFF' : theme.text }]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const SIP_FREQUENCIES = [
  { id: "OM", label: "Monthly" },
  { id: "Q", label: "Quarterly" },
  { id: "WD", label: "Weekly" },
  { id: "H", label: "Half Yearly" },
  { id: "Y", label: "Yearly" },
];

function getDefaultSipStartDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 35);
  const day = String(date.getDate()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function getDefaultSipEndDate(): string {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 10);
  const day = String(date.getDate()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
}

function SIPCard({ sip, onFolioPress, userCredentials, selectedMemberId }: { 
  sip: SIPData; 
  onFolioPress: () => void;
  userCredentials: { login: string; pwd: string } | null;
  selectedMemberId: string | null;
}) {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const navigation = useNavigation<any>();
  const currentValue = parseNumber(sip.currval);
  const xirrValue = parseNumber(sip.xirr);
  const isPositiveXirr = xirrValue >= 0;
  const installmentAmount = parseInstallmentSum(sip.installment);

  const [showCartModal, setShowCartModal] = useState(false);
  const [showAmountModal, setShowAmountModal] = useState(false);
  const [investmentType, setInvestmentType] = useState<"lumpsum" | "sip">("lumpsum");
  const [amount, setAmount] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sipStartDate, setSipStartDate] = useState(getDefaultSipStartDate());
  const [sipEndDate, setSipEndDate] = useState(getDefaultSipEndDate());
  const [sipFreq, setSipFreq] = useState("OM");
  const [sipDay, setSipDay] = useState("1");
  const [sipAmount, setSipAmount] = useState("");

  const handleSchemePress = async () => {
    try {
      const schemeUrl = new URL("/api/screener/finnsys-scheme-by-name", getApiUrl());
      schemeUrl.searchParams.set("schemeName", sip.scheme_name || "");
      
      const schemeResponse = await fetch(schemeUrl.toString());
      const schemeData = await schemeResponse.json();
      
      if (schemeData.success && schemeData.data?.schmId) {
        navigation.navigate('SchemeDetails', { schmId: schemeData.data.schmId });
      }
    } catch (error) {
      console.error("Error fetching scheme details:", error);
    }
  };

  const handleSelectType = (type: "lumpsum" | "sip") => {
    setShowCartModal(false);
    setInvestmentType(type);
    setAmount("");
    setErrorMessage(null);
    if (type === "sip") {
      setSipStartDate(getDefaultSipStartDate());
      setSipEndDate(getDefaultSipEndDate());
      setSipFreq("OM");
      setSipDay("1");
      setSipAmount("");
    }
    setShowAmountModal(true);
  };

  const handleAddToCart = async () => {
    if (investmentType === "lumpsum") {
      if (!amount || parseInt(amount) <= 0) {
        setErrorMessage("Please enter a valid amount");
        return;
      }
      if (parseInt(amount) < 5000) {
        setErrorMessage("Minimum Lumpsum investment is ₹5,000");
        return;
      }
    } else {
      if (!amount || parseInt(amount) <= 0) {
        setErrorMessage("Please enter a valid initial purchase amount");
        return;
      }
      if (parseInt(amount) < 1000) {
        setErrorMessage("Minimum initial purchase amount is ₹1,000");
        return;
      }
      if (!sipAmount || parseInt(sipAmount) <= 0) {
        setErrorMessage("Please enter a valid SIP installment amount");
        return;
      }
      if (parseInt(sipAmount) < 500) {
        setErrorMessage("Minimum SIP installment amount is ₹500");
        return;
      }
      if (!sipDay || parseInt(sipDay) < 1 || parseInt(sipDay) > 31) {
        setErrorMessage("Please enter a valid SIP debit day (1-31)");
        return;
      }
    }

    if (!selectedMemberId || !userCredentials) {
      setErrorMessage("Please select a member to invest for");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const finnsysSchemeUrl = new URL("/api/screener/finnsys-scheme-by-name", getApiUrl());
      finnsysSchemeUrl.searchParams.set("schemeName", sip.scheme_name || "");
      
      const finnsysResponse = await fetch(finnsysSchemeUrl.toString());
      const finnsysData = await finnsysResponse.json();

      if (!finnsysData.success || !finnsysData.data) {
        setErrorMessage("Oops! It seems this scheme is not yet in our distribution list. No worry - We will get back to you soon to activate this scheme for your transaction.");
        setIsLoading(false);
        return;
      }

      const finnsysScheme = finnsysData.data;
      
      if (investmentType === "lumpsum") {
        const cartUrl = new URL("/api/cart/add", getApiUrl());
        const response = await apiRequest("POST", cartUrl.toString(), {
          login: userCredentials.login,
          pwd: userCredentials.pwd,
          invid: selectedMemberId,
          sub_txn_type: "N",
          amc_code: finnsysScheme.amcCode || finnsysScheme.amcId,
          amc_name: finnsysScheme.amcName,
          prod_code: finnsysScheme.platformSchemeCode,
          prod_name: finnsysScheme.schemeName,
          txn_amount: parseInt(amount).toString(),
        });
        const result = await response.json();
        if (result.success) {
          setShowAmountModal(false);
          setAmount("");
          queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
        } else {
          setErrorMessage(result.message || "Failed to add to cart");
        }
      } else {
        const cartUrl = new URL("/api/cart/add-sip", getApiUrl());
        const response = await apiRequest("POST", cartUrl.toString(), {
          login: userCredentials.login,
          pwd: userCredentials.pwd,
          invid: selectedMemberId,
          sub_txn_type: "S",
          amc_code: finnsysScheme.amcCode || finnsysScheme.amcId,
          amc_name: finnsysScheme.amcName,
          prod_code: finnsysScheme.platformSchemeCode,
          prod_name: finnsysScheme.schemeName,
          txn_amount: parseInt(amount).toString(),
          sip_st_date: sipStartDate,
          sip_en_date: sipEndDate,
          sip_freq: sipFreq,
          sip_day: sipDay,
          sip_amt: parseInt(sipAmount).toString(),
        });
        const result = await response.json();
        if (result.success) {
          setShowAmountModal(false);
          setAmount("");
          setSipAmount("");
          queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
        } else {
          setErrorMessage(result.message || "Failed to add SIP to cart");
        }
      }
    } catch (error) {
      setErrorMessage("Failed to add to cart. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={[styles.folioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.folioHeader}>
        <Pressable onPress={handleSchemePress} style={styles.schemeNamePressable}>
          <ThemedText style={[styles.schemeName, { color: theme.primary }]} numberOfLines={2}>
            {sip.scheme_name}
          </ThemedText>
        </Pressable>
        <View style={styles.headerRight}>
          <Pressable style={styles.cartIconButton} onPress={() => setShowCartModal(true)}>
            <Feather name="shopping-cart" size={18} color={theme.primary} />
          </Pressable>
          <View style={[
            styles.statusBadge, 
            { backgroundColor: sip.status === 'Active' ? theme.success + '20' : theme.textTertiary + '20' }
          ]}>
            <ThemedText style={[
              styles.statusBadgeText, 
              { color: sip.status === 'Active' ? theme.success : theme.textTertiary }
            ]}>
              {sip.status}
            </ThemedText>
          </View>
        </View>
      </View>

      <Modal visible={showCartModal} transparent animationType="fade" onRequestClose={() => setShowCartModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowCartModal(false)}>
          <View style={styles.cartModalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]}>
                <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>Select Investment Type</ThemedText>
                  <Pressable onPress={() => setShowCartModal(false)}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <View style={styles.cartModalOptions}>
                  <Pressable style={[styles.cartModalOption, { backgroundColor: theme.primary, borderColor: theme.primary }]} onPress={() => handleSelectType("lumpsum")}>
                    <ThemedText style={{ fontSize: 24, fontWeight: "700", color: "#FFFFFF" }}>₹</ThemedText>
                    <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>Lumpsum</ThemedText>
                  </Pressable>
                  <Pressable style={[styles.cartModalOption, { backgroundColor: theme.success, borderColor: theme.success }]} onPress={() => handleSelectType("sip")}>
                    <Feather name="refresh-cw" size={24} color="#FFFFFF" />
                    <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>SIP</ThemedText>
                  </Pressable>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal visible={showAmountModal} transparent animationType="fade" onRequestClose={() => setShowAmountModal(false)}>
        <TouchableWithoutFeedback onPress={() => setShowAmountModal(false)}>
          <View style={styles.cartModalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]}>
                <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>{investmentType === "lumpsum" ? "Lumpsum" : "SIP"} Investment</ThemedText>
                  <Pressable onPress={() => setShowAmountModal(false)}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <ScrollView style={styles.sipModalScrollView} contentContainerStyle={styles.amountModalBody}>
                  <ThemedText style={[styles.amountSchemeText, { color: theme.textSecondary }]} numberOfLines={2}>{sip.scheme_name}</ThemedText>
                  <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>{investmentType === "sip" ? "Initial Purchase Amount" : "Investment Amount"}</ThemedText>
                  <View style={styles.amountInputContainer}>
                    <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                    <TextInput style={[styles.amountInput, { color: theme.text, borderColor: theme.border }]} placeholder="Enter amount" placeholderTextColor={theme.textTertiary} keyboardType="numeric" value={amount} onChangeText={(text) => setAmount(text.replace(/[^0-9]/g, ""))} />
                  </View>
                  {investmentType === "sip" ? (
                    <>
                      <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>SIP Installment Amount</ThemedText>
                      <View style={styles.amountInputContainer}>
                        <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                        <TextInput style={[styles.amountInput, { color: theme.text, borderColor: theme.border }]} placeholder="Monthly SIP amount" placeholderTextColor={theme.textTertiary} keyboardType="numeric" value={sipAmount} onChangeText={(text) => setSipAmount(text.replace(/[^0-9]/g, ""))} />
                      </View>
                      <View style={styles.sipDateRow}>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Start Date</ThemedText>
                          <TextInput style={[styles.sipDateInput, { color: theme.text, borderColor: theme.border }]} value={sipStartDate} onChangeText={setSipStartDate} placeholder="DD-Mon-YYYY" placeholderTextColor={theme.textTertiary} />
                        </View>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>End Date</ThemedText>
                          <TextInput style={[styles.sipDateInput, { color: theme.text, borderColor: theme.border }]} value={sipEndDate} onChangeText={setSipEndDate} placeholder="DD-Mon-YYYY" placeholderTextColor={theme.textTertiary} />
                        </View>
                      </View>
                      <View style={styles.sipDateRow}>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Frequency</ThemedText>
                          <View style={[styles.sipFreqPicker, { borderColor: theme.border }]}>
                            {SIP_FREQUENCIES.map((freq) => (
                              <Pressable key={freq.id} style={[styles.sipFreqOption, sipFreq === freq.id && { backgroundColor: theme.primary }]} onPress={() => setSipFreq(freq.id)}>
                                <ThemedText style={[styles.sipFreqText, { color: sipFreq === freq.id ? "#FFFFFF" : theme.text }]}>{freq.label}</ThemedText>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      </View>
                      <View style={styles.sipDayContainer}>
                        <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Debit Day (1-31)</ThemedText>
                        <TextInput style={[styles.sipDayInput, { color: theme.text, borderColor: theme.border }]} placeholder="1" placeholderTextColor={theme.textTertiary} keyboardType="numeric" value={sipDay} onChangeText={(text) => { const num = text.replace(/[^0-9]/g, ""); if (num === "" || (parseInt(num) >= 1 && parseInt(num) <= 31)) { setSipDay(num); }}} maxLength={2} />
                      </View>
                    </>
                  ) : null}
                  {errorMessage ? (
                    <View style={[styles.errorBox, { backgroundColor: "#FEE2E2", borderColor: "#EF4444" }]}>
                      <Feather name="alert-circle" size={16} color="#EF4444" />
                      <ThemedText style={[styles.errorText, { color: "#DC2626" }]}>{errorMessage}</ThemedText>
                    </View>
                  ) : null}
                  <Pressable style={[styles.addToCartButton, { backgroundColor: theme.primary }]} onPress={handleAddToCart} disabled={isLoading}>
                    {isLoading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <ThemedText style={styles.addToCartButtonText}>Add to Cart</ThemedText>}
                  </Pressable>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
      
      <View style={styles.tagRow}>
        <View style={[styles.tag, { backgroundColor: theme.primary + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.primary }]}>
            {sip.asset_type}
          </ThemedText>
        </View>
        <View style={[styles.tag, { backgroundColor: theme.accent + '15' }]}>
          <ThemedText style={[styles.tagText, { color: theme.accent }]}>
            {sip.scheme_type}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Folio
          </ThemedText>
          <Pressable onPress={onFolioPress}>
            <ThemedText style={[styles.detailValueLink, { color: theme.primary }]}>
              {sip.folio}
            </ThemedText>
          </Pressable>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            SIP Amount
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.success }]}>
            {formatCurrency(installmentAmount)}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Start Date
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.start_date || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Debit Day
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.debit_day || '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Bank
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>
            {sip.bank_name || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Account
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.bank_ac_no ? `xxxxxx${sip.bank_ac_no.slice(-4)}` : '-'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Total Installments
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {sip.tot_inst || '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Balance Units
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {parseNumber(sip.balunits).toFixed(2)}
          </ThemedText>
        </View>
      </View>

      <View style={styles.detailsGrid}>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Avg Cost NAV
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {parseNumber(sip.balunits) > 0 
              ? `₹${((parseInstallmentSum(sip.installment) * parseNumber(sip.tot_inst)) / parseNumber(sip.balunits)).toFixed(4)}`
              : '-'}
          </ThemedText>
        </View>
        <View style={styles.detailItem}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Current NAV
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.text }]}>
            {parseNumber(sip.balunits) > 0 
              ? `₹${(currentValue / parseNumber(sip.balunits)).toFixed(4)}`
              : '-'}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
            Current Value
          </ThemedText>
          <ThemedText style={[styles.metricValue, { color: theme.text }]}>
            {formatCurrency(currentValue)}
          </ThemedText>
        </View>
        <View style={styles.metricItem}>
          <ThemedText style={[styles.metricLabel, { color: theme.textSecondary }]}>
            XIRR
          </ThemedText>
          <ThemedText style={[styles.metricValue, { color: isPositiveXirr ? theme.success : theme.danger }]}>
            {sip.xirr || '-'}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

export default function SIPDetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId, isGroupHead, selectedMemberName } = useFamily();

  const initialTab = route.params?.initialTab as 'SIP' | 'STP' | undefined;
  const [activeTab, setActiveTab] = useState<'SIP' | 'STP'>(initialTab || 'SIP');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAMC, setSelectedAMC] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const isConsolidatedView = selectedMemberId === 0 || selectedMemberId === "0";

  const { data, isLoading, isError } = useQuery<{ sipData: SIPData[], stpData: any[] }>({
    queryKey: ['/api/sip', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/sip", baseUrl);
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
        throw new Error("Failed to fetch SIP data");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
  });

  const sipData = data?.sipData || [];
  const stpData: SIPData[] = data?.stpData || [];
  const currentData = activeTab === 'SIP' ? sipData : stpData;

  useLayoutEffect(() => {
    const today = new Date();
    const dateStr = today.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    const memberDisplay = selectedMemberName || '';
    navigation.setOptions({
      headerTitle: `${activeTab} Report`,
      headerRight: () => (
        <View style={{ alignItems: 'flex-end', marginRight: 12, maxWidth: 140 }}>
          <ThemedText style={{ fontSize: 11, color: '#666', fontWeight: '500' }} numberOfLines={1}>
            {memberDisplay}
          </ThemedText>
          <ThemedText style={{ fontSize: 10, color: '#999' }}>
            as on {dateStr}
          </ThemedText>
        </View>
      ),
    });
  }, [navigation, activeTab, currentData.length, selectedMemberName]);

  const uniqueAMCs = useMemo(() => {
    const amcs = [...new Set(currentData.map(s => s.amc).filter(Boolean))];
    return amcs.sort();
  }, [currentData]);

  const uniqueNames = useMemo(() => {
    const names = [...new Set(currentData.map(s => s.invname).filter(Boolean))];
    return names.sort();
  }, [currentData]);

  const filteredData = useMemo(() => {
    return currentData.filter(sip => {
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesSearch = 
          sip.scheme_name?.toLowerCase().includes(query) ||
          sip.folio?.toLowerCase().includes(query) ||
          sip.bank_name?.toLowerCase().includes(query);
        if (!matchesSearch) return false;
      }
      if (selectedAMC && sip.amc !== selectedAMC) return false;
      if (selectedName && sip.invname !== selectedName) return false;
      return true;
    });
  }, [currentData, searchQuery, selectedAMC, selectedName]);

  const assetAllocationData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(sip => {
      const type = sip.asset_type || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(sip.currval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[index % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const schemeTypeData = useMemo(() => {
    const groups: Record<string, number> = {};
    filteredData.forEach(sip => {
      const type = sip.scheme_type || 'Other';
      groups[type] = (groups[type] || 0) + parseNumber(sip.currval);
    });
    return Object.entries(groups)
      .map(([name, value], index) => ({ name, value, color: CHART_COLORS[(index + 2) % CHART_COLORS.length] }))
      .sort((a, b) => b.value - a.value);
  }, [filteredData]);

  const activeSIPs = filteredData.filter(s => s.status === 'Active');
  const totalSipValue = filteredData.reduce((sum, s) => sum + parseNumber(s.currval), 0);
  const totalMonthlyAmount = activeSIPs.reduce((sum, s) => sum + parseInstallmentSum(s.installment), 0);

  const handleTabChange = (tab: 'SIP' | 'STP') => {
    setActiveTab(tab);
    setSearchQuery('');
    setSelectedAMC(null);
    setSelectedName(null);
  };

  const handleFolioPress = (sip: SIPData) => {
    navigation.navigate('SOADetails', {
      folio: sip.actualfolio || sip.folio,
      schemeName: sip.scheme_name,
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl + 20,
        },
      ]}
      showsVerticalScrollIndicator={true}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      bounces={true}
    >
      <View style={[styles.investorHeader, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Feather name="user" size={18} color={theme.primary} />
        <ThemedText style={[styles.investorHeaderText, { color: theme.text }]}>
          {selectedMemberName}
        </ThemedText>
      </View>

      {!initialTab ? (
        <View style={[styles.tabToggle, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <Pressable
            style={[
              styles.tabButton,
              activeTab === 'SIP' ? { backgroundColor: theme.primary } : null,
            ]}
            onPress={() => handleTabChange('SIP')}
          >
            <ThemedText style={[styles.tabButtonText, { color: activeTab === 'SIP' ? '#FFFFFF' : theme.text }]}>
              SIP ({sipData.length})
            </ThemedText>
          </Pressable>
          <Pressable
            style={[
              styles.tabButton,
              activeTab === 'STP' ? { backgroundColor: theme.primary } : null,
            ]}
            onPress={() => handleTabChange('STP')}
          >
            <ThemedText style={[styles.tabButtonText, { color: activeTab === 'STP' ? '#FFFFFF' : theme.text }]}>
              STP ({stpData.length})
            </ThemedText>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.searchContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <Feather name="search" size={18} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search schemes, folios..."
          placeholderTextColor={theme.textTertiary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 ? (
          <Pressable onPress={() => setSearchQuery('')}>
            <Feather name="x" size={18} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {isConsolidatedView && isGroupHead && uniqueNames.length > 1 ? (
        <View style={styles.filterSection}>
          <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>
            Filter by Member
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            <FilterPill 
              label="All" 
              selected={selectedName === null} 
              onPress={() => setSelectedName(null)} 
            />
            {uniqueNames.map((name) => (
              <FilterPill 
                key={name} 
                label={name || ''} 
                selected={selectedName === name} 
                onPress={() => setSelectedName(selectedName === name ? null : name!)} 
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      {uniqueAMCs.length > 1 ? (
        <View style={styles.filterSection}>
          <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>
            Filter by AMC
          </ThemedText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll}>
            <FilterPill 
              label="All" 
              selected={selectedAMC === null} 
              onPress={() => setSelectedAMC(null)} 
            />
            {uniqueAMCs.map((amc) => (
              <FilterPill 
                key={amc} 
                label={amc || ''} 
                selected={selectedAMC === amc} 
                onPress={() => setSelectedAMC(selectedAMC === amc ? null : amc!)} 
              />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={[styles.summaryCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Total {activeTab} Value
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
              {formatCurrency(totalSipValue)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Monthly {activeTab}
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.primary }]}>
              {formatCurrency(totalMonthlyAmount)}
            </ThemedText>
          </View>
          <View style={styles.summaryItem}>
            <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
              Active {activeTab}s
            </ThemedText>
            <ThemedText style={[styles.summaryValue, { color: theme.success }]}>
              {activeSIPs.length}
            </ThemedText>
          </View>
        </View>
      </View>

      {filteredData.length > 0 ? (
        <View style={[styles.chartsSection, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <HorizontalBarChart data={assetAllocationData} title="Asset Allocation" />
          <View style={[styles.chartDivider, { backgroundColor: theme.border }]} />
          <HorizontalBarChart data={schemeTypeData} title="Scheme Types" />
        </View>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading {activeTab} data...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load {activeTab} data
          </ThemedText>
        </View>
      ) : filteredData.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="repeat" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            {currentData.length === 0 ? `No ${activeTab} registrations found` : `No matching ${activeTab}s`}
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            {currentData.length === 0 
              ? `Start a ${activeTab} to see your systematic investments here.`
              : 'Try adjusting your search or filters.'}
          </ThemedText>
        </View>
      ) : (
        filteredData.map((sip, index) => (
          <SIPCard 
            key={`${sip.folio}-${index}`} 
            sip={sip} 
            onFolioPress={() => handleFolioPress(sip)}
            userCredentials={user?.usr && user?.pwd ? { login: user.usr, pwd: user.pwd } : null}
            selectedMemberId={selectedMemberId !== null && selectedMemberId !== 0 ? String(selectedMemberId) : user?.invid ? String(user.invid) : null}
          />
        ))
      )}

      {currentData.length > 0 ? (
        <View style={[styles.reportFooterNote, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="info" size={14} color={theme.textSecondary} style={{ marginTop: 2 }} />
          <ThemedText style={[styles.reportFooterText, { color: theme.textSecondary }]}>
            If you have restructured / changed anything in your {activeTab} amount or Date, then exact data change will reflect in next month's report view. Meanwhile you can connect your RM if you find any discrepancy in the report.
          </ThemedText>
        </View>
      ) : null}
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
  tabToggle: {
    flexDirection: 'row',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 3,
  },
  tabButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.xs,
  },
  tabButtonText: {
    ...Typography.body,
    fontWeight: '700',
    fontSize: 14,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
    paddingVertical: 4,
  },
  filterSection: {
    gap: Spacing.xs,
  },
  filterLabel: {
    ...Typography.caption,
    marginLeft: Spacing.xs,
  },
  filterScroll: {
    flexGrow: 0,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    marginRight: Spacing.xs,
  },
  filterPillText: {
    ...Typography.small,
    fontWeight: '500',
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
  summaryCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryItem: {
    alignItems: "center",
    flex: 1,
  },
  summaryLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  summaryValue: {
    ...Typography.h4,
    fontWeight: "700",
  },
  investorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  investorHeaderText: {
    ...Typography.body,
    fontWeight: '600',
  },
  chartsSection: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.md,
  },
  chartDivider: {
    height: 1,
  },
  barChartContainer: {
    gap: Spacing.sm,
  },
  chartTitle: {
    ...Typography.small,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  barsContainer: {
    gap: Spacing.sm,
  },
  barRow: {
    gap: 4,
  },
  barLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  barLabel: {
    ...Typography.small,
    flex: 1,
  },
  barPercentage: {
    ...Typography.small,
    fontWeight: '600',
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...Typography.caption,
    maxWidth: 100,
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
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
  folioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.sm,
  },
  folioHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.sm,
  },
  schemeName: {
    ...Typography.body,
    fontWeight: "600",
    flex: 1,
  },
  schemeNamePressable: {
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  statusBadgeText: {
    ...Typography.small,
    fontWeight: "600",
  },
  tagRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  tag: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  tagText: {
    ...Typography.caption,
    fontWeight: '500',
  },
  detailsGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  detailItem: {
    flex: 1,
  },
  detailLabel: {
    ...Typography.caption,
    marginBottom: 2,
  },
  detailValue: {
    ...Typography.body,
    fontWeight: "500",
  },
  detailValueLink: {
    ...Typography.body,
    fontWeight: "600",
    textDecorationLine: 'underline',
  },
  divider: {
    height: 1,
    marginVertical: Spacing.xs,
  },
  metricsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  metricItem: {
    alignItems: "center",
    flex: 1,
  },
  metricLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  metricValue: {
    ...Typography.body,
    fontWeight: "700",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  cartIconButton: {
    padding: Spacing.xs,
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
  reportFooterNote: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    marginTop: 8,
    marginBottom: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  reportFooterText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
    fontStyle: "italic",
  },
});

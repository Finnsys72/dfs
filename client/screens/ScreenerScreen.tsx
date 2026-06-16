import { View, StyleSheet, TextInput, Pressable, ScrollView, Modal, TouchableWithoutFeedback, FlatList, ActivityIndicator, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useState, useRef, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import { useFamily } from "@/contexts/FamilyContext";
import { useAuth } from "@/contexts/AuthContext";

type ProductType = "mutual_funds" | "sif" | "aif" | "pms" | "fds";
type FundStyle = "all" | "active" | "passive";
type ViewType = "short_term" | "long_term" | "ytd" | "risk_reward";
type ShortTermPeriod = "1D" | "1W" | "1M" | "3M" | "6M" | "1Y";
type LongTermPeriod = "3Y" | "5Y" | "10Y" | "15Y" | "20Y";

const VIEW_TYPES: { id: ViewType; label: string }[] = [
  { id: "short_term", label: "Short Term Returns" },
  { id: "long_term", label: "Long Term Returns" },
  { id: "ytd", label: "YTD Returns" },
  { id: "risk_reward", label: "Risk-Reward Ratios" },
];

function getYTDDays(): number {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const diffTime = now.getTime() - startOfYear.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

function isYTDOverOneYear(): boolean {
  return getYTDDays() >= 365;
}

const SHORT_TERM_PERIODS: ShortTermPeriod[] = ["1D", "1W", "1M", "3M", "6M", "1Y"];
const LONG_TERM_PERIODS: LongTermPeriod[] = ["3Y", "5Y", "10Y", "15Y", "20Y"];

const PRODUCT_TYPES: { id: ProductType; label: string; available: boolean }[] = [
  { id: "mutual_funds", label: "Mutual Funds", available: true },
  { id: "sif", label: "SIF", available: false },
  { id: "aif", label: "AIF", available: false },
  { id: "pms", label: "PMS", available: false },
  { id: "fds", label: "FDs", available: false },
];

const FUND_STYLES: { id: FundStyle; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "passive", label: "Passive" },
];

interface Scheme {
  schmId: string;
  schemeName: string;
  mappingCode: string;
  fundHouse: string;
  schemeCategory: string;
  schemeType: string;
  nav: string;
  navDate: string;
  returnValue?: number | null;
}

interface DropdownOption {
  id: string;
  label: string;
}

function getAmcAbbreviation(fundHouse: string): string {
  if (!fundHouse) return "MF";
  const words = fundHouse.replace(/Mutual Fund/gi, "").trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return fundHouse.substring(0, 2).toUpperCase();
}

function getAmcColor(amcName: string): string {
  const colors = [
    "#0A4D68", "#00C896", "#6366F1", "#EC4899", "#F59E0B", 
    "#10B981", "#8B5CF6", "#EF4444", "#3B82F6", "#14B8A6"
  ];
  let hash = 0;
  for (let i = 0; i < amcName.length; i++) {
    hash = amcName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

function toTitleCase(str: string): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .split(" ")
    .map(word => {
      // Keep AMC names and acronyms in uppercase
      const uppercaseWords = [
        "SBI", "DSP", "HDFC", "ICICI", "UTI", "LIC", "IDFC", "HSBC", "PPFAS", 
        "ITI", "NJ", "JM", "BOI", "NPS", "PGIM", "ABSL", "IIFL", "SIP", "NAV", 
        "NFO", "ETF", "FOF", "ELSS", "MF", "AMC", "ESG", "PSU", "IT", "US", "FMP"
      ];
      if (uppercaseWords.includes(word.toUpperCase())) {
        return word.toUpperCase();
      }
      // Keep small words lowercase (unless first word)
      const smallWords = ["of", "the", "and", "in", "for", "on", "at", "to", "a", "an"];
      if (smallWords.includes(word)) {
        return word;
      }
      // Capitalize first letter
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ")
    // Ensure first letter is always capitalized
    .replace(/^./, c => c.toUpperCase());
}

function FilterDropdown({ 
  label, 
  value, 
  options, 
  onSelect,
  testID,
}: { 
  label: string; 
  value: string; 
  options: DropdownOption[]; 
  onSelect: (id: string) => void;
  testID?: string;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [isOpen, setIsOpen] = useState(false);
  
  const selectedOption = options.find(o => o.id === value);

  return (
    <View style={styles.filterDropdownWrapper}>
      <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>{label}</ThemedText>
      <Pressable
        onPress={() => setIsOpen(true)}
        style={[styles.filterDropdown, { borderColor: theme.border, backgroundColor: theme.inputBackground }]}
        testID={testID}
      >
        <ThemedText 
          style={[styles.filterDropdownText, { color: selectedOption ? theme.text : theme.textTertiary }]}
          numberOfLines={1}
        >
          {selectedOption?.label || (value && value !== "all" ? value.replace(/^(Equity Scheme - |Debt Scheme - |Hybrid Scheme - |Solution Oriented Scheme - )/, '') : "Select")}
        </ThemedText>
        <Feather name="chevron-down" size={16} color={theme.textSecondary} />
      </Pressable>
      
      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        hardwareAccelerated
        onRequestClose={() => setIsOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsOpen(false)}>
          <View style={[styles.modalOverlay, { paddingTop: insets.top }]}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.modalContent,
                  { backgroundColor: theme.cardBackground, paddingBottom: insets.bottom },
                ]}
              >
                <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.modalTitle, { color: theme.text }]}>{label}</ThemedText>
                  <Pressable onPress={() => setIsOpen(false)} hitSlop={12}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <ScrollView 
                  style={styles.modalScrollView}
                  contentContainerStyle={styles.modalScroll}
                  showsVerticalScrollIndicator={true}
                  bounces={false}
                  nestedScrollEnabled
                >
                  {options.map((option) => {
                    const isSelected = option.id === value;
                    return (
                      <Pressable
                        key={option.id}
                        onPress={() => {
                          onSelect(option.id);
                          setIsOpen(false);
                        }}
                        style={[
                          styles.modalOption,
                          { borderBottomColor: theme.border },
                          isSelected && { backgroundColor: theme.primaryLight },
                        ]}
                      >
                        <ThemedText 
                          style={[
                            styles.modalOptionText, 
                            { color: isSelected ? theme.primary : theme.text },
                            isSelected && { fontWeight: "600" },
                          ]}
                        >
                          {option.label}
                        </ThemedText>
                        {isSelected ? (
                          <Feather name="check" size={20} color={theme.primary} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

interface FinnsysScheme {
  schmId: string;
  amcCode: string;
  amcId: string;
  amcName: string;
  schemeName: string;
  platformSchemeCode: string;
  nseSchemeCode: string;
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

function SchemeCard({ scheme, period, returnType, selectedMemberId, userCredentials, onSchemePress }: { 
  scheme: Scheme; 
  period: string; 
  returnType: "Abs" | "CAGR";
  selectedMemberId: string | null;
  userCredentials: { login: string; pwd: string } | null;
  onSchemePress?: (schmId: string) => void;
}) {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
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
  
  const amcAbbr = getAmcAbbreviation(scheme.fundHouse);
  const amcColor = getAmcColor(scheme.fundHouse);
  
  const returnValue = scheme.returnValue;
  const hasReturn = returnValue !== undefined && returnValue !== null && !isNaN(returnValue);
  const isPositive = hasReturn && returnValue >= 0;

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
      const finnsysSchemeUrl = new URL("/api/screener/finnsys-scheme", getApiUrl());
      finnsysSchemeUrl.searchParams.set("mappingCode", scheme.mappingCode);
      if (user?.invid) finnsysSchemeUrl.searchParams.set("userId", String(user.invid));
      if (user?.invname) finnsysSchemeUrl.searchParams.set("clientName", user.invname);
      finnsysSchemeUrl.searchParams.set("schemeName", scheme.schemeName || "");
      
      const finnsysResponse = await fetch(finnsysSchemeUrl.toString());
      const finnsysData = await finnsysResponse.json();

      if (!finnsysData.success || !finnsysData.data) {
        setErrorMessage("Oops! It seems this scheme is not yet in our distribution list. No worry - We will get back to you soon to activate this scheme for your transaction.");
        setIsLoading(false);
        return;
      }

      const finnsysScheme: FinnsysScheme = finnsysData.data;
      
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
    <Pressable 
      style={[styles.schemeCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
      onPress={() => onSchemePress?.(scheme.schmId)}
    >
      <View style={[styles.amcIcon, { backgroundColor: amcColor }]}>
        <ThemedText style={styles.amcIconText}>{amcAbbr}</ThemedText>
      </View>
      <View style={styles.schemeInfo}>
        <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
          {toTitleCase(scheme.schemeName)}
        </ThemedText>
        <ThemedText style={[styles.amcNameLabel, { color: theme.textSecondary }]} numberOfLines={1}>
          {toTitleCase(scheme.fundHouse)}
        </ThemedText>
      </View>
      <View style={styles.returnContainer}>
        {hasReturn ? (
          <ThemedText style={[styles.returnValue, { color: isPositive ? theme.success : theme.danger }]}>
            {isPositive ? "+" : ""}{returnValue.toFixed(2)}%
          </ThemedText>
        ) : (
          <ThemedText style={[styles.returnValue, { color: theme.textTertiary }]}>--</ThemedText>
        )}
        <Pressable style={styles.cartIconButton} onPress={() => setShowCartModal(true)}>
          <Feather name="shopping-cart" size={18} color={theme.primary} />
        </Pressable>
      </View>

      <Modal
        visible={showCartModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCartModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowCartModal(false)}>
          <View style={styles.cartModalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]}>
                <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>
                    Select Investment Type
                  </ThemedText>
                  <Pressable onPress={() => setShowCartModal(false)}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <View style={styles.cartModalOptions}>
                  <Pressable
                    style={[styles.cartModalOption, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                    onPress={() => handleSelectType("lumpsum")}
                  >
                    <ThemedText style={{ fontSize: 24, fontWeight: "700", color: "#FFFFFF" }}>₹</ThemedText>
                    <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>
                      Lumpsum
                    </ThemedText>
                  </Pressable>
                  <Pressable
                    style={[styles.cartModalOption, { backgroundColor: theme.success, borderColor: theme.success }]}
                    onPress={() => handleSelectType("sip")}
                  >
                    <Feather name="refresh-cw" size={24} color="#FFFFFF" />
                    <ThemedText style={[styles.cartModalOptionText, { color: "#FFFFFF" }]}>
                      SIP
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      <Modal
        visible={showAmountModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAmountModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowAmountModal(false)}>
          <View style={styles.cartModalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.cartModalContent, { backgroundColor: theme.cardBackground }]}>
                <View style={[styles.cartModalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.cartModalTitle, { color: theme.text }]}>
                    {investmentType === "lumpsum" ? "Lumpsum" : "SIP"} Investment
                  </ThemedText>
                  <Pressable onPress={() => setShowAmountModal(false)}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <ScrollView style={styles.sipModalScrollView} contentContainerStyle={styles.amountModalBody}>
                  <ThemedText style={[styles.amountSchemeText, { color: theme.textSecondary }]} numberOfLines={2}>
                    {toTitleCase(scheme.schemeName)}
                  </ThemedText>
                  
                  <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>
                    {investmentType === "sip" ? "Initial Purchase Amount" : "Investment Amount"}
                  </ThemedText>
                  <View style={styles.amountInputContainer}>
                    <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                    <TextInput
                      style={[styles.amountInput, { color: theme.text, borderColor: theme.border }]}
                      placeholder="Enter amount"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      value={amount}
                      onChangeText={(text) => setAmount(text.replace(/[^0-9]/g, ""))}
                    />
                  </View>

                  {investmentType === "sip" ? (
                    <>
                      <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>
                        SIP Installment Amount
                      </ThemedText>
                      <View style={styles.amountInputContainer}>
                        <ThemedText style={[styles.amountPrefix, { color: theme.text }]}>₹</ThemedText>
                        <TextInput
                          style={[styles.amountInput, { color: theme.text, borderColor: theme.border }]}
                          placeholder="Monthly SIP amount"
                          placeholderTextColor={theme.textTertiary}
                          keyboardType="numeric"
                          value={sipAmount}
                          onChangeText={(text) => setSipAmount(text.replace(/[^0-9]/g, ""))}
                        />
                      </View>

                      <View style={styles.sipDateRow}>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Start Date</ThemedText>
                          <TextInput
                            style={[styles.sipDateInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.cardBackground }]}
                            value={sipStartDate}
                            onChangeText={setSipStartDate}
                            placeholder="DD-Mon-YYYY"
                            placeholderTextColor={theme.textTertiary}
                          />
                        </View>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>End Date</ThemedText>
                          <TextInput
                            style={[styles.sipDateInput, { color: theme.text, borderColor: theme.border, backgroundColor: theme.cardBackground }]}
                            value={sipEndDate}
                            onChangeText={setSipEndDate}
                            placeholder="DD-Mon-YYYY"
                            placeholderTextColor={theme.textTertiary}
                          />
                        </View>
                      </View>

                      <View style={styles.sipDateRow}>
                        <View style={styles.sipDateField}>
                          <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Frequency</ThemedText>
                          <View style={[styles.sipFreqPicker, { borderColor: theme.border }]}>
                            {SIP_FREQUENCIES.map((freq) => (
                              <Pressable
                                key={freq.id}
                                style={[
                                  styles.sipFreqOption,
                                  sipFreq === freq.id && { backgroundColor: theme.primary }
                                ]}
                                onPress={() => setSipFreq(freq.id)}
                              >
                                <ThemedText style={[
                                  styles.sipFreqText,
                                  { color: sipFreq === freq.id ? "#FFFFFF" : theme.text }
                                ]}>
                                  {freq.label}
                                </ThemedText>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      </View>

                      <View style={styles.sipDayContainer}>
                        <ThemedText style={[styles.sipFieldLabel, { color: theme.text }]}>Debit Day (1-31)</ThemedText>
                        <TextInput
                          style={[styles.sipDayInput, { color: theme.text, borderColor: theme.border }]}
                          placeholder="1"
                          placeholderTextColor={theme.textTertiary}
                          keyboardType="numeric"
                          value={sipDay}
                          onChangeText={(text) => {
                            const num = text.replace(/[^0-9]/g, "");
                            if (num === "" || (parseInt(num) >= 1 && parseInt(num) <= 31)) {
                              setSipDay(num);
                            }
                          }}
                          maxLength={2}
                        />
                      </View>
                    </>
                  ) : null}

                  {errorMessage ? (
                    <View style={[styles.errorBox, { backgroundColor: "#FEE2E2", borderColor: "#EF4444" }]}>
                      <Feather name="alert-circle" size={16} color="#EF4444" />
                      <ThemedText style={[styles.errorText, { color: "#DC2626" }]}>
                        {errorMessage}
                      </ThemedText>
                    </View>
                  ) : null}
                  <Pressable
                    style={[styles.addToCartButton, { backgroundColor: theme.primary }]}
                    onPress={handleAddToCart}
                    disabled={isLoading}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <ThemedText style={styles.addToCartButtonText}>Add to Cart</ThemedText>
                    )}
                  </Pressable>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </Pressable>
  );
}

function ComingSoonState({ productLabel }: { productLabel: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="clock" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
        {productLabel} Coming Soon
      </ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        We're working on bringing you {productLabel}. Stay tuned for updates!
      </ThemedText>
    </View>
  );
}

const ITEMS_PER_PAGE = 25;

export default function ScreenerScreen() {
  const { theme } = useTheme();
  const { selectedMemberId, members } = useFamily();
  const { user } = useAuth();
  const navigation = useNavigation<any>();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<ProductType>("mutual_funds");
  const [selectedFundHouse, setSelectedFundHouse] = useState("all");
  const [selectedAssetType, setSelectedAssetType] = useState("equity");
  const [selectedCategory, setSelectedCategory] = useState("Equity Scheme - Small Cap Fund");
  const [selectedFundStyle, setSelectedFundStyle] = useState<FundStyle>("active");
  const [selectedViewType, setSelectedViewType] = useState<ViewType>("short_term");
  const [selectedShortTermPeriod, setSelectedShortTermPeriod] = useState<ShortTermPeriod>("3M");
  const [selectedLongTermPeriod, setSelectedLongTermPeriod] = useState<LongTermPeriod>("5Y");
  const [currentPage, setCurrentPage] = useState(1);
  const [showDisclosure, setShowDisclosure] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const inputRef = useRef<TextInput>(null);

  // Get selected member ID for cart - use selectedMemberId from context, or user's own invid
  const cartMemberId = selectedMemberId !== null && selectedMemberId !== 0 
    ? String(selectedMemberId) 
    : user?.invid ? String(user.invid) : null;
  const userCreds = user?.usr && user?.pwd ? { login: user.usr, pwd: user.pwd } : null;

  const selectedProductInfo = PRODUCT_TYPES.find(p => p.id === selectedProduct);
  const isShortTerm = selectedViewType === "short_term";
  const isYTD = selectedViewType === "ytd";
  const ytdIsOverOneYear = isYTDOverOneYear();
  
  const currentPeriod = isYTD 
    ? "YTD" 
    : isShortTerm 
      ? selectedShortTermPeriod 
      : selectedLongTermPeriod;
  const periodOptions = isShortTerm ? SHORT_TERM_PERIODS : LONG_TERM_PERIODS;
  const currentReturnType: "Abs" | "CAGR" = isYTD 
    ? (ytdIsOverOneYear ? "CAGR" : "Abs")
    : (isShortTerm ? "Abs" : "CAGR");

  const { data: filtersData } = useQuery<{ success: boolean; data: { fundHouses: string[]; categories: string[]; groupedCategories: { equity: string[]; debt: string[]; hybrid: string[]; solution: string[]; other: string[] } } }>({
    queryKey: ["/api/screener/filters"],
    queryFn: async () => {
      const url = new URL("/api/screener/filters", getApiUrl());
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, data: { fundHouses: [], categories: [], groupedCategories: { equity: [], debt: [], hybrid: [], solution: [], other: [] } } };
      return response.json();
    },
    staleTime: 6 * 60 * 60 * 1000,
  });

  const { data: schemesData, isLoading: schemesLoading } = useQuery<{ success: boolean; data: Scheme[] }>({
    queryKey: ["/api/screener/schemes", selectedFundHouse, selectedCategory, selectedFundStyle],
    queryFn: async () => {
      const url = new URL("/api/screener/schemes", getApiUrl());
      url.searchParams.set("fundHouse", selectedFundHouse);
      url.searchParams.set("schemeCategory", selectedCategory);
      url.searchParams.set("fundStyle", selectedFundStyle);
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, data: [] };
      return response.json();
    },
    staleTime: 5 * 60 * 1000,
  });

  const filteredSchemesBase = useMemo(() => {
    let schemes = schemesData?.data || [];
    if (selectedAssetType !== "all") {
      const prefixMap: Record<string, string> = {
        equity: "Equity Scheme",
        debt: "Debt Scheme",
        hybrid: "Hybrid Scheme",
        solution: "Solution Oriented",
      };
      const prefix = prefixMap[selectedAssetType];
      if (prefix) {
        schemes = schemes.filter(s => s.schemeCategory?.startsWith(prefix));
      }
    }
    if (searchQuery.trim()) {
      const queryWords = searchQuery.toLowerCase().split(/\s+/).filter(w => w.length > 0);
      schemes = schemes.filter(s => {
        const sn = s.schemeName?.toLowerCase() || "";
        const fh = s.fundHouse?.toLowerCase() || "";
        return queryWords.every(word => `${sn} ${fh}`.includes(word));
      });
    }
    return schemes;
  }, [schemesData?.data, searchQuery, selectedAssetType]);

  const totalSchemes = filteredSchemesBase.length;
  const totalPages = Math.ceil(totalSchemes / ITEMS_PER_PAGE);

  const allMappingCodesKey = useMemo(() => {
    return filteredSchemesBase.map(s => s.mappingCode).filter(Boolean).sort().join(",");
  }, [filteredSchemesBase]);

  const { data: returnsData, isLoading: returnsLoading } = useQuery<{ success: boolean; returns: Record<string, number | null> }>({
    queryKey: ["/api/screener/batch-returns", allMappingCodesKey, currentPeriod, selectedViewType],
    queryFn: async () => {
      const mappingCodes = filteredSchemesBase
        .filter(s => s.mappingCode)
        .map(s => s.mappingCode);

      if (mappingCodes.length === 0) return { success: true, returns: {} };

      const url = new URL("/api/screener/batch-returns", getApiUrl());
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mappingCodes,
          period: currentPeriod,
          viewType: selectedViewType,
        }),
      });

      if (!response.ok) return { success: false, returns: {} };
      return response.json();
    },
    enabled: allMappingCodesKey.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const sortedFilteredSchemes = useMemo(() => {
    const returns = returnsData?.returns || {};
    return [...filteredSchemesBase].sort((a, b) => {
      const retA = a.mappingCode ? returns[a.mappingCode] : null;
      const retB = b.mappingCode ? returns[b.mappingCode] : null;
      if (retA == null && retB == null) return 0;
      if (retA == null) return 1;
      if (retB == null) return -1;
      return retB - retA;
    });
  }, [filteredSchemesBase, returnsData]);

  const paginatedSchemesBase = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return sortedFilteredSchemes.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [sortedFilteredSchemes, currentPage]);

  const fundHouseOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [{ id: "all", label: "All Fund Houses" }];
    if (filtersData?.data?.fundHouses) {
      filtersData.data.fundHouses.forEach(fh => {
        options.push({ id: fh, label: fh });
      });
    }
    return options;
  }, [filtersData]);

  const assetTypeOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [{ id: "all", label: "All Asset Types" }];
    if (filtersData?.data?.groupedCategories) {
      const { equity, debt, hybrid, solution } = filtersData.data.groupedCategories;
      if (equity.length > 0) options.push({ id: "equity", label: "Equity" });
      if (debt.length > 0) options.push({ id: "debt", label: "Debt" });
      if (hybrid.length > 0) options.push({ id: "hybrid", label: "Hybrid" });
      if (solution.length > 0) options.push({ id: "solution", label: "Solution Oriented" });
    }
    return options;
  }, [filtersData]);

  const categoryOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [{ id: "all", label: "All Categories" }];
    if (filtersData?.data?.groupedCategories) {
      const { equity, debt, hybrid, solution } = filtersData.data.groupedCategories;
      const prefixMap: Record<string, { cats: string[]; prefix: string }> = {
        equity: { cats: equity, prefix: 'Equity Scheme - ' },
        debt: { cats: debt, prefix: 'Debt Scheme - ' },
        hybrid: { cats: hybrid, prefix: 'Hybrid Scheme - ' },
        solution: { cats: solution, prefix: 'Solution Oriented Scheme - ' },
      };
      if (selectedAssetType === "all") {
        Object.values(prefixMap).forEach(({ cats, prefix }) => {
          cats.forEach(c => options.push({ id: c, label: c.replace(prefix, '') }));
        });
      } else {
        const selected = prefixMap[selectedAssetType];
        if (selected) {
          selected.cats.forEach(c => options.push({ id: c, label: c.replace(selected.prefix, '') }));
        }
      }
    }
    return options;
  }, [filtersData, selectedAssetType]);

  const fundStyleOptions: DropdownOption[] = FUND_STYLES.map(fs => ({
    id: fs.id,
    label: fs.label,
  }));

  const handleFundHouseChange = (id: string) => {
    setSelectedFundHouse(id);
    setCurrentPage(1);
  };

  const handleAssetTypeChange = (id: string) => {
    setSelectedAssetType(id);
    setSelectedCategory("all");
    setCurrentPage(1);
  };

  const handleCategoryChange = (id: string) => {
    setSelectedCategory(id);
    setCurrentPage(1);
  };

  const handleFundStyleChange = (id: FundStyle) => {
    setSelectedFundStyle(id);
    setCurrentPage(1);
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    setCurrentPage(1);
  };

  const paginatedSchemes = useMemo(() => {
    const returns = returnsData?.returns || {};
    return paginatedSchemesBase.map(scheme => ({
      ...scheme,
      returnValue: scheme.mappingCode ? returns[scheme.mappingCode] : undefined,
    }));
  }, [paginatedSchemesBase, returnsData]);

  const filteredSchemes = filteredSchemesBase;

  const categoryAverage = useMemo(() => {
    if (selectedCategory === "all") return null;
    const returns = returnsData?.returns || {};
    const allSchemesWithReturns = filteredSchemesBase
      .map(s => s.mappingCode ? returns[s.mappingCode] : null)
      .filter((r): r is number => r !== null && r !== undefined && !isNaN(r));
    if (allSchemesWithReturns.length === 0) return null;
    const sum = allSchemesWithReturns.reduce((acc, r) => acc + r, 0);
    return sum / allSchemesWithReturns.length;
  }, [filteredSchemesBase, returnsData, selectedCategory]);

  const handleSchemePress = (schmId: string) => {
    navigation.navigate('SchemeDetails', { schmId });
  };

  const renderSchemeItem = ({ item }: { item: Scheme }) => (
    <SchemeCard 
      scheme={item} 
      period={currentPeriod} 
      returnType={currentReturnType}
      selectedMemberId={cartMemberId}
      userCredentials={userCreds}
      onSchemePress={handleSchemePress}
    />
  );

  return (
    <ThemedView style={styles.container}>
      <View style={styles.searchContainer}>
        <View style={[styles.searchBox, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
          <Feather name="search" size={20} color={theme.textSecondary} />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search schemes..."
            placeholderTextColor={theme.textTertiary}
            value={searchQuery}
            onChangeText={handleSearchChange}
            returnKeyType="search"
            testID="input-search"
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery("")} testID="button-clear-search">
              <Feather name="x" size={20} color={theme.textSecondary} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {selectedProductInfo?.available ? (
        <>
          <Pressable
            style={[styles.filterToggleButton, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            onPress={() => setShowFilters(!showFilters)}
            testID="button-toggle-filters"
          >
            <View style={styles.filterToggleLeft}>
              <Feather name="filter" size={18} color={theme.primary} />
              <ThemedText style={[styles.filterToggleText, { color: theme.text }]}>Filters</ThemedText>
              {(selectedFundHouse !== "all" || selectedAssetType !== "equity" || selectedCategory !== "all" || selectedFundStyle !== "active") ? (
                <View style={[styles.filterBadge, { backgroundColor: theme.primary }]}>
                  <ThemedText style={styles.filterBadgeText}>
                    {[selectedFundHouse !== "all", selectedAssetType !== "equity", selectedCategory !== "all", selectedFundStyle !== "active"].filter(Boolean).length}
                  </ThemedText>
                </View>
              ) : null}
            </View>
            <Feather name={showFilters ? "chevron-up" : "chevron-down"} size={18} color={theme.textSecondary} />
          </Pressable>

          {showFilters ? (
            <View style={styles.filtersContainer}>
              <View style={styles.filterRow}>
                <FilterDropdown
                  label="Fund House"
                  value={selectedFundHouse}
                  options={fundHouseOptions}
                  onSelect={handleFundHouseChange}
                  testID="dropdown-fund-house"
                />
                <FilterDropdown
                  label="Asset Type"
                  value={selectedAssetType}
                  options={assetTypeOptions}
                  onSelect={handleAssetTypeChange}
                  testID="dropdown-asset-type"
                />
              </View>
              <View style={styles.filterRow}>
                <FilterDropdown
                  label="Category"
                  value={selectedCategory}
                  options={categoryOptions}
                  onSelect={handleCategoryChange}
                  testID="dropdown-category"
                />
                <FilterDropdown
                  label="Fund Style"
                  value={selectedFundStyle}
                  options={fundStyleOptions}
                  onSelect={(id) => handleFundStyleChange(id as FundStyle)}
                  testID="dropdown-fund-style"
                />
              </View>
            </View>
          ) : null}

          <View style={styles.viewTypeContainer}>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.viewTypeContent}
            >
              {VIEW_TYPES.map((viewType) => {
                const isSelected = selectedViewType === viewType.id;
                return (
                  <Pressable
                    key={viewType.id}
                    onPress={() => setSelectedViewType(viewType.id)}
                    style={[
                      styles.viewTypeChip,
                      {
                        backgroundColor: isSelected ? theme.primary : "transparent",
                        borderColor: isSelected ? theme.primary : theme.border,
                      },
                    ]}
                    testID={`chip-view-${viewType.id}`}
                  >
                    <ThemedText
                      style={[
                        styles.viewTypeChipText,
                        {
                          color: isSelected ? "#FFFFFF" : theme.textSecondary,
                          fontWeight: isSelected ? "600" : "400",
                        },
                      ]}
                    >
                      {viewType.label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {(selectedViewType === "short_term" || selectedViewType === "long_term") ? (
            <View style={styles.periodContainer}>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.periodContent}
              >
                {periodOptions.map((period) => {
                  const isSelected = currentPeriod === period;
                  return (
                    <Pressable
                      key={period}
                      onPress={() => {
                        if (isShortTerm) {
                          setSelectedShortTermPeriod(period as ShortTermPeriod);
                        } else {
                          setSelectedLongTermPeriod(period as LongTermPeriod);
                        }
                      }}
                      style={[
                        styles.periodChip,
                        {
                          backgroundColor: isSelected ? theme.primary : "transparent",
                          borderColor: isSelected ? theme.primary : theme.border,
                        },
                      ]}
                      testID={`chip-period-${period}`}
                    >
                      <ThemedText
                        style={[
                          styles.periodChipText,
                          {
                            color: isSelected ? "#FFFFFF" : theme.textSecondary,
                            fontWeight: isSelected ? "600" : "400",
                          },
                        ]}
                      >
                        {period}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {schemesLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.primary} />
              <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
                Loading schemes...
              </ThemedText>
            </View>
          ) : returnsLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.primary} />
              <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
                Fetching returns & sorting by performance...
              </ThemedText>
              <ThemedText style={[styles.loadingSubText, { color: theme.textTertiary }]}>
                Analysing {filteredSchemesBase.length} schemes
              </ThemedText>
            </View>
          ) : filteredSchemes.length > 0 ? (
            <>
              <View style={[styles.statsRow, { borderBottomColor: theme.border }]}>
                <ThemedText style={[styles.statsText, { color: theme.text }]}>
                  Total No(s) = {totalSchemes}
                </ThemedText>
              </View>
              <FlatList
                data={paginatedSchemes}
                renderItem={renderSchemeItem}
                keyExtractor={(item) => item.schmId}
                contentContainerStyle={[styles.schemeList, { paddingBottom: totalPages > 1 ? Spacing.md : Spacing.xl }]}
                showsVerticalScrollIndicator={false}
                testID="list-schemes"
              />
              {totalPages > 1 ? (
                <View style={[styles.paginationContainer, { paddingBottom: Spacing.md }]}>
                  <View style={styles.paginationControls}>
                    <Pressable
                      onPress={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      style={[styles.paginationButton, { backgroundColor: currentPage === 1 ? theme.backgroundSecondary : theme.primary }]}
                    >
                      <Feather name="chevron-left" size={20} color={currentPage === 1 ? theme.textTertiary : "#FFFFFF"} />
                    </Pressable>
                    <View style={styles.paginationInfo}>
                      <ThemedText style={[styles.paginationText, { color: theme.text }]}>
                        Page {currentPage} of {totalPages}
                      </ThemedText>
                    </View>
                    <Pressable
                      onPress={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      style={[styles.paginationButton, { backgroundColor: currentPage === totalPages ? theme.backgroundSecondary : theme.primary }]}
                    >
                      <Feather name="chevron-right" size={20} color={currentPage === totalPages ? theme.textTertiary : "#FFFFFF"} />
                    </Pressable>
                  </View>
                  <Pressable
                    onPress={() => setShowDisclosure(true)}
                    style={[styles.disclosureButton, { backgroundColor: "#DAA52020", borderColor: "#DAA520" }]}
                  >
                    <Feather name="alert-circle" size={18} color="#DAA520" />
                  </Pressable>
                </View>
              ) : null}

              <Modal
                visible={showDisclosure}
                transparent
                animationType="fade"
                onRequestClose={() => setShowDisclosure(false)}
              >
                <TouchableWithoutFeedback onPress={() => setShowDisclosure(false)}>
                  <View style={styles.disclosureOverlay}>
                    <TouchableWithoutFeedback>
                      <View style={[styles.disclosureModal, { backgroundColor: theme.cardBackground }]}>
                        <View style={styles.disclosureHeader}>
                          <View style={styles.disclosureTitleRow}>
                            <Feather name="alert-triangle" size={20} color={theme.warning} />
                            <ThemedText style={[styles.disclosureTitle, { color: theme.text }]}>
                              Disclaimer
                            </ThemedText>
                          </View>
                          <Pressable onPress={() => setShowDisclosure(false)}>
                            <Feather name="x" size={24} color={theme.textSecondary} />
                          </Pressable>
                        </View>
                        <ScrollView style={styles.disclosureContent}>
                          <ThemedText style={[styles.disclosureText, { color: theme.textSecondary }]}>
                            Mutual Fund investments are subject to market risks, read all scheme related documents carefully. The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. The Mutual Fund is not guaranteeing or assuring any dividend under any of the schemes and the same is subject to the availability and adequacy of distributable surplus. Investors are requested to review the prospectus carefully and obtain expert professional advice with regard to specific legal, tax and financial implications of the investment/participation in the scheme.
                          </ThemedText>
                        </ScrollView>
                        <Pressable
                          style={[styles.disclosureCloseButton, { backgroundColor: theme.primary }]}
                          onPress={() => setShowDisclosure(false)}
                        >
                          <ThemedText style={styles.disclosureCloseText}>I Understand</ThemedText>
                        </Pressable>
                      </View>
                    </TouchableWithoutFeedback>
                  </View>
                </TouchableWithoutFeedback>
              </Modal>
            </>
          ) : (
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="search" size={48} color={theme.textTertiary} />
              </View>
              <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
                No Schemes Found
              </ThemedText>
              <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Try adjusting your filters to find schemes.
              </ThemedText>
            </View>
          )}
        </>
      ) : (
        <View style={styles.emptyContainer}>
          <ComingSoonState productLabel={selectedProductInfo?.label || ""} />
        </View>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  productFilterContainer: {
    paddingVertical: Spacing.sm,
  },
  productFilterContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  productChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1.5,
    gap: Spacing.xs,
  },
  productChipText: {
    ...Typography.body,
    fontSize: 14,
  },
  viewTypeContainer: {
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  viewTypeContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  viewTypeChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  viewTypeChipText: {
    fontSize: 13,
  },
  periodContainer: {
    paddingVertical: Spacing.sm,
  },
  periodContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  periodChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: 16,
    borderWidth: 1,
  },
  periodChipText: {
    fontSize: 12,
  },
  searchContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    height: Spacing.inputHeight,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
  },
  filterToggleButton: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    marginHorizontal: Spacing.lg,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterToggleLeft: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: Spacing.sm,
  },
  filterToggleText: {
    fontSize: 14,
    fontWeight: "600" as const,
  },
  filterBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingHorizontal: 6,
  },
  filterBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700" as const,
  },
  filtersContainer: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  filterDropdownWrapper: {
    flex: 1,
    gap: Spacing.xs,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  filterDropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    height: 44,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  filterDropdownText: {
    flex: 1,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    maxHeight: "85%",
    flexShrink: 1,
  },
  modalScrollView: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  modalScroll: {
    paddingBottom: Spacing.xl,
  },
  modalOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalOptionText: {
    fontSize: 16,
    flex: 1,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  statsText: {
    fontSize: 13,
    fontWeight: "600",
  },
  paginationContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  paginationControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
    flex: 1,
    justifyContent: "center",
  },
  paginationButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  paginationInfo: {
    minWidth: 100,
    alignItems: "center",
  },
  paginationText: {
    fontSize: 14,
    fontWeight: "500",
  },
  schemeList: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    gap: Spacing.sm,
  },
  schemeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  amcIcon: {
    width: 44,
    height: 44,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  amcIconText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  schemeInfo: {
    flex: 1,
    gap: 2,
  },
  schemeName: {
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 18,
  },
  amcNameLabel: {
    fontSize: 12,
  },
  returnContainer: {
    alignItems: "flex-end",
    minWidth: 70,
  },
  returnValue: {
    fontSize: 16,
    fontWeight: "700",
  },
  returnPeriod: {
    fontSize: 10,
    marginTop: 2,
  },
  cartIconButton: {
    marginTop: 4,
    padding: 4,
  },
  cartModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  cartModalContent: {
    width: "100%",
    maxWidth: 320,
    borderRadius: BorderRadius.lg,
    overflow: "hidden",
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
  amountModalBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  amountSchemeText: {
    fontSize: 14,
    textAlign: "center",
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
  sipModalScrollView: {
    maxHeight: 450,
  },
  sipFieldLabel: {
    fontSize: 13,
    fontWeight: "500",
    marginTop: Spacing.xs,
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  loadingSubText: {
    fontSize: 12,
    marginTop: -Spacing.xs,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    paddingTop: Spacing["3xl"],
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    fontWeight: "600",
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
    lineHeight: 22,
  },
  disclosureButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: Spacing.md,
  },
  disclosureOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  disclosureModal: {
    width: "100%",
    maxWidth: 400,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    maxHeight: "80%",
  },
  disclosureHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  disclosureTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  disclosureTitle: {
    ...Typography.h3,
    fontWeight: "700",
  },
  disclosureContent: {
    marginBottom: Spacing.lg,
  },
  disclosureText: {
    ...Typography.body,
    lineHeight: 22,
  },
  disclosureCloseButton: {
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
  },
  disclosureCloseText: {
    ...Typography.body,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});

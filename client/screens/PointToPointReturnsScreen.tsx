import React, { useState, useLayoutEffect, useCallback, useMemo, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
  Pressable,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useP2P } from "@/contexts/P2PContext";
import { formatCurrency } from "@/lib/format-currency";

interface PointToPointResponse {
  success: boolean;
  openingDate: string;
  closingDate: string;
  openingBalance: number;
  closingBalance: number;
  additions: number;
  redemptions: number;
  xirr: number;
  daysDiff: number;
  chartData: Array<{ month: string; purchases: number; redemptions: number }>;
  folioCount: number;
}

const formatFullCurrency = (num: number): string => {
  if (num === 0) return "0.00";
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  if (absNum >= 10000000) {
    return (isNegative ? "-" : "") + (absNum / 10000000).toFixed(4) + " Cr";
  } else if (absNum >= 100000) {
    return (isNegative ? "-" : "") + (absNum / 100000).toFixed(2) + " L";
  }
  return (isNegative ? "-" : "") + absNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (date: Date): string => {
  const day = date.getDate().toString().padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

const formatDateDisplay = (date: Date): string => {
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

const formatApiDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Parse display date string (DD-MMM-YYYY) back to Date object
const parseDisplayDate = (dateStr: string): Date => {
  const months: { [key: string]: number } = {
    'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
    'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
  };
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return new Date(parseInt(parts[2]), months[parts[1]] || 0, parseInt(parts[0]));
  }
  return new Date(dateStr);
};

const GOLDEN_COLOR = "#E5A525";
const SUCCESS_COLOR = "#00C896";
const PRIMARY_COLOR = "#0A4D68";

export default function PointToPointReturnsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId, selectedMemberName } = useFamily();
  const navigation = useNavigation();
  
  // Use P2P context for background loading with progress
  const { data: p2pData, isLoading, isError, statusMessage, folioProgress, progressAnim, fetchP2P, lastFetchKey } = useP2P();
  
  // Spinning animation
  const spinAnim = useRef(new Animated.Value(0)).current;
  
  useEffect(() => {
    if (isLoading) {
      Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: false,
        })
      ).start();
    } else {
      spinAnim.stopAnimation();
      spinAnim.setValue(0);
    }
  }, [isLoading, spinAnim]);

  // Default to April 1st of current FY for opening date
  const getCurrentFYStart = (): Date => {
    const today = new Date();
    const year = today.getMonth() >= 3 ? today.getFullYear() : today.getFullYear() - 1;
    return new Date(year, 3, 1); // April 1st
  };

  const [openingDate, setOpeningDate] = useState<Date>(getCurrentFYStart());
  const [closingDate, setClosingDate] = useState<Date>(new Date());
  const [showOpeningPicker, setShowOpeningPicker] = useState(false);
  const [showClosingPicker, setShowClosingPicker] = useState(false);
  
  // Track if initial fetch was triggered this session
  const initialFetchTriggered = useRef(false);

  // Auto-fetch on mount if not already fetched and no data exists
  useEffect(() => {
    if (user?.usr && user?.pwd && !initialFetchTriggered.current && !isLoading && !p2pData) {
      const fromDate = formatApiDate(openingDate);
      const toDate = formatApiDate(closingDate);
      fetchP2P(fromDate, toDate);
      initialFetchTriggered.current = true;
    }
  }, [user?.usr, user?.pwd, isLoading, p2pData, openingDate, closingDate, fetchP2P]);

  const handleRefetch = () => {
    const fromDate = formatApiDate(openingDate);
    const toDate = formatApiDate(closingDate);
    fetchP2P(fromDate, toDate);
  };
  
  // Map p2pData to expected format
  const data = p2pData ? {
    success: p2pData.success,
    openingDate: p2pData.fromDate,
    closingDate: p2pData.toDate,
    openingBalance: p2pData.openingBalance,
    closingBalance: p2pData.closingBalance,
    additions: p2pData.newAdditions,
    redemptions: p2pData.redemptions,
    xirr: p2pData.xirr,
    daysDiff: p2pData.days || 0,
    chartData: p2pData.chartData?.map(d => ({ month: d.month, purchases: d.purchase, redemptions: d.redemption })) || [],
    folioCount: p2pData.totalSchemes,
  } : null;

  const generatePDF = useCallback(async () => {
    if (!data) return;
    
    try {
      const now = new Date();
      const dateStr = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;

      const isPositive = data.xirr >= 0;
      const xirrColor = isPositive ? '#00C896' : '#E53935';
      const pdfInvestedBase = data.openingBalance + data.additions;
      const pdfNetGain = data.closingBalance - data.openingBalance - data.additions + data.redemptions;
      const pdfAbsoluteReturn = pdfInvestedBase > 0 ? (pdfNetGain / pdfInvestedBase) * 100 : 0;
      const pdfIsPositiveAbs = pdfAbsoluteReturn >= 0;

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
            .period-section { background: #FFF8E7; padding: 15px; border-radius: 8px; margin-bottom: 20px; border-left: 4px solid #E67E22; }
            .period-title { font-weight: bold; color: #E67E22; margin-bottom: 8px; }
            .period-dates { display: flex; justify-content: space-between; }
            .summary-grid { display: flex; flex-wrap: wrap; gap: 15px; margin-bottom: 20px; }
            .summary-card { flex: 1; min-width: 150px; background: #f8f9fa; padding: 15px; border-radius: 8px; border: 1px solid #e0e0e0; }
            .summary-label { font-size: 10px; color: #666; margin-bottom: 4px; }
            .summary-value { font-size: 18px; font-weight: bold; color: #333; }
            .xirr-section { background: linear-gradient(135deg, ${isPositive ? '#00C896' : '#E53935'}, ${isPositive ? '#00A67D' : '#C62828'}); padding: 20px; border-radius: 8px; color: white; text-align: center; margin-bottom: 20px; }
            .xirr-label { font-size: 12px; opacity: 0.9; }
            .xirr-value { font-size: 32px; font-weight: bold; margin: 5px 0; }
            .xirr-days { font-size: 11px; opacity: 0.8; }
            .transactions-section { margin-bottom: 20px; }
            .transactions-title { font-weight: bold; color: #333; margin-bottom: 10px; }
            .transactions-grid { display: flex; gap: 20px; }
            .transaction-item { flex: 1; padding: 12px; border-radius: 6px; }
            .addition { background: #E8F5E9; border-left: 3px solid #00C896; }
            .redemption { background: #FFEBEE; border-left: 3px solid #E53935; }
            .disclaimer { margin-top: 25px; padding: 12px; background: #fff9e6; border: 1px solid #ffd54f; border-radius: 6px; font-size: 10px; color: #666; line-height: 1.5; }
            .disclaimer-title { font-weight: bold; color: #333; margin-bottom: 5px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="contact">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          
          <div class="report-title">Point-to-Point Returns Report</div>
          <div class="report-date">(Generated on: ${dateStr})</div>
          
          <div class="period-section">
            <div class="period-title">Selected Period</div>
            <div class="period-dates">
              <div><strong>Opening Date:</strong> ${formatDate(openingDate)}</div>
              <div><strong>Closing Date:</strong> ${formatDate(closingDate)}</div>
            </div>
          </div>

          <div class="summary-grid">
            <div class="summary-card">
              <div class="summary-label">Opening Balance</div>
              <div class="summary-value">₹${formatFullCurrency(data.openingBalance)}</div>
            </div>
            <div class="summary-card">
              <div class="summary-label">Closing Balance</div>
              <div class="summary-value">₹${formatFullCurrency(data.closingBalance)}</div>
            </div>
          </div>

          <div class="transactions-section">
            <div class="transactions-title">Transactions During Period</div>
            <div class="transactions-grid">
              <div class="transaction-item addition">
                <div style="font-size: 10px; color: #666;">New Additions</div>
                <div style="font-size: 16px; font-weight: bold; color: #00C896;">+₹${formatFullCurrency(data.additions)}</div>
              </div>
              <div class="transaction-item redemption">
                <div style="font-size: 10px; color: #666;">Redemptions</div>
                <div style="font-size: 16px; font-weight: bold; color: #E53935;">-₹${formatFullCurrency(data.redemptions)}</div>
              </div>
            </div>
            <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #e0e0e0; display: flex; justify-content: space-between; align-items: center;">
              <span style="font-size: 12px; font-weight: 600; color: #333;">Net In/Out</span>
              <span style="font-size: 14px; font-weight: bold; color: ${(data.additions - data.redemptions) >= 0 ? '#00C896' : '#E53935'};">${(data.additions - data.redemptions) >= 0 ? '+' : ''}₹${formatFullCurrency(Math.abs(data.additions - data.redemptions))}</span>
            </div>
          </div>

          <div style="display: flex; gap: 15px; margin-bottom: 20px;">
            <div style="flex: 1; background: linear-gradient(135deg, ${pdfIsPositiveAbs ? '#00C896' : '#E53935'}, ${pdfIsPositiveAbs ? '#00A67D' : '#C62828'}); padding: 20px; border-radius: 8px; color: white; text-align: center;">
              <div style="font-size: 12px; opacity: 0.9;">Absolute Return</div>
              <div style="font-size: 28px; font-weight: bold; margin: 5px 0;">${pdfAbsoluteReturn >= 0 ? '+' : ''}${pdfAbsoluteReturn.toFixed(2)}%</div>
              <div style="font-size: 11px; opacity: 0.8;">${data.daysDiff} Days · Total Gain %</div>
            </div>
            <div style="flex: 1; background: linear-gradient(135deg, ${isPositive ? '#00C896' : '#E53935'}, ${isPositive ? '#00A67D' : '#C62828'}); padding: 20px; border-radius: 8px; color: white; text-align: center;">
              <div style="font-size: 12px; opacity: 0.9;">Annualised (XIRR)</div>
              <div style="font-size: 28px; font-weight: bold; margin: 5px 0;">${data.xirr >= 0 ? '+' : ''}${data.xirr.toFixed(2)}%</div>
              <div style="font-size: 11px; opacity: 0.8;">Per year, cashflow-adjusted</div>
            </div>
          </div>
          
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
        link.download = `Point_to_Point_Returns_${formatApiDate(openingDate)}_to_${formatApiDate(closingDate)}.pdf`;
        link.click();
      } else {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  }, [data, openingDate, closingDate]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={generatePDF} style={{ padding: 8, marginRight: -4 }}>
          <Feather name="download" size={22} color="#0A4D68" />
        </Pressable>
      ),
    });
  }, [navigation, generatePDF]);

  // Calculate max bar height for chart
  const maxChartValue = useMemo(() => {
    if (!data?.chartData) return 1;
    let max = 0;
    data.chartData.forEach((item) => {
      if (item.purchases > max) max = item.purchases;
      if (item.redemptions > max) max = item.redemptions;
    });
    return max || 1;
  }, [data?.chartData]);

  const handleOpeningDateChange = (event: any, selectedDate?: Date) => {
    setShowOpeningPicker(false);
    if (selectedDate) {
      setOpeningDate(selectedDate);
    }
  };

  const handleClosingDateChange = (event: any, selectedDate?: Date) => {
    setShowClosingPicker(false);
    if (selectedDate) {
      setClosingDate(selectedDate);
    }
  };

  // Progress loader - same style as Aging Report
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
              <Text style={[styles.progressCount, { color: PRIMARY_COLOR }]}>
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

  if (isLoading) {
    return renderProgressLoader();
  }

  if (isError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <Text style={[styles.errorText, { color: theme.danger }]}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  const isPositiveXIRR = (data?.xirr || 0) >= 0;
  const netTransactions = (data?.additions || 0) - (data?.redemptions || 0);

  // Absolute Return = (Closing - Opening - Net Inflows) / (Opening + Additions) * 100
  // Shown alongside XIRR/Annualised so users see both gain % and annualised % regardless of period
  const investedBase = (data?.openingBalance || 0) + (data?.additions || 0);
  const netGain = (data?.closingBalance || 0) - (data?.openingBalance || 0) - (data?.additions || 0) + (data?.redemptions || 0);
  const absoluteReturn = investedBase > 0 ? (netGain / investedBase) * 100 : 0;
  const isPositiveAbs = absoluteReturn >= 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing.md, borderRadius: 8, borderWidth: 1, gap: Spacing.sm, marginBottom: Spacing.md, marginHorizontal: Spacing.md, backgroundColor: theme.cardBackground, borderColor: theme.border }}>
          <Feather name="user" size={18} color="#0A4D68" />
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            {selectedMemberName || user?.invname || "Client"}
          </Text>
        </View>

        {/* Date Range Selector - Native only */}
        {Platform.OS !== 'web' ? (
          <View style={styles.dateSection}>
            <View style={styles.dateSectionHeader}>
              <Feather name="calendar" size={18} color="#E67E22" />
              <Text style={styles.dateSectionTitle}>Select Period</Text>
            </View>
            <View style={styles.datePickersRow}>
              <View style={styles.datePickerContainer}>
                <Text style={styles.dateLabel}>Opening Date</Text>
                <Pressable
                  style={styles.dateButton}
                  onPress={() => setShowOpeningPicker(true)}
                >
                  <Text style={styles.dateButtonText}>{formatDateDisplay(openingDate)}</Text>
                  <Feather name="calendar" size={16} color="#666" />
                </Pressable>
              </View>
              <View style={styles.datePickerContainer}>
                <Text style={styles.dateLabel}>Closing Date</Text>
                <Pressable
                  style={styles.dateButton}
                  onPress={() => setShowClosingPicker(true)}
                >
                  <Text style={styles.dateButtonText}>{formatDateDisplay(closingDate)}</Text>
                  <Feather name="calendar" size={16} color="#666" />
                </Pressable>
              </View>
            </View>
            <Pressable
              style={[styles.applyDateButton, isLoading ? styles.applyDateButtonDisabled : null]}
              onPress={handleRefetch}
              disabled={isLoading}
              testID="button-apply-p2p-dates"
            >
              <Feather name="refresh-cw" size={16} color="#fff" />
              <Text style={styles.applyDateButtonText}>
                {isLoading ? "Loading..." : "Apply"}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Web date inputs */}
        {Platform.OS === 'web' ? (
          <View style={styles.webDateInputsRow}>
            <View style={styles.webDateInputContainer}>
              <Text style={styles.webDateLabel}>Opening Date</Text>
              <input
                type="date"
                value={formatApiDate(openingDate)}
                min={p2pData?.firstTransactionDate ? formatApiDate(parseDisplayDate(p2pData.firstTransactionDate)) : undefined}
                max={formatApiDate(closingDate)}
                onChange={(e) => {
                  if (e.target.value) {
                    setOpeningDate(new Date(e.target.value));
                  }
                }}
                style={{
                  padding: 12,
                  fontSize: 15,
                  fontFamily: 'System, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                  borderRadius: 8,
                  border: '1px solid #ddd',
                  width: '100%',
                  backgroundColor: '#fff',
                }}
              />
            </View>
            <View style={styles.webDateInputContainer}>
              <Text style={styles.webDateLabel}>Closing Date</Text>
              <input
                type="date"
                value={formatApiDate(closingDate)}
                min={p2pData?.firstTransactionDate ? formatApiDate(parseDisplayDate(p2pData.firstTransactionDate)) : formatApiDate(openingDate)}
                onChange={(e) => {
                  if (e.target.value) {
                    setClosingDate(new Date(e.target.value));
                  }
                }}
                style={{
                  padding: 12,
                  fontSize: 15,
                  fontFamily: 'System, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                  borderRadius: 8,
                  border: '1px solid #ddd',
                  width: '100%',
                  backgroundColor: '#fff',
                }}
              />
            </View>
            <Pressable style={styles.refetchIconButton} onPress={handleRefetch}>
              <Feather name="check-circle" size={24} color="#fff" />
            </Pressable>
          </View>
        ) : null}

        {/* Native date pickers */}
        {Platform.OS !== 'web' && showOpeningPicker ? (
          <DateTimePicker
            value={openingDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleOpeningDateChange}
            minimumDate={p2pData?.firstTransactionDate ? parseDisplayDate(p2pData.firstTransactionDate) : undefined}
            maximumDate={closingDate}
          />
        ) : null}

        {Platform.OS !== 'web' && showClosingPicker ? (
          <DateTimePicker
            value={closingDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleClosingDateChange}
            minimumDate={p2pData?.firstTransactionDate ? parseDisplayDate(p2pData.firstTransactionDate) : openingDate}
          />
        ) : null}

        {/* Transactions Chart */}
        {data?.chartData && data.chartData.length > 0 ? (
          <View style={styles.chartSection}>
            <View style={styles.chartHeader}>
              <Text style={styles.chartTitle}>Transactions Chart</Text>
              <View style={styles.chartLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#00C896' }]} />
                  <Text style={styles.legendText}>Purchase</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#E53935' }]} />
                  <Text style={styles.legendText}>Redemption</Text>
                </View>
              </View>
            </View>
            <View style={styles.chartContainer}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.barsContainer}>
                  {data.chartData.map((item, index) => {
                    const purchaseHeight = (item.purchases / maxChartValue) * 120;
                    const redemptionHeight = (item.redemptions / maxChartValue) * 120;
                    return (
                      <View key={index} style={styles.barGroup}>
                        <View style={styles.barsRow}>
                          {item.purchases > 0 ? (
                            <View style={[styles.bar, { height: purchaseHeight, backgroundColor: '#00C896' }]} />
                          ) : null}
                          {item.redemptions > 0 ? (
                            <View style={[styles.bar, { height: redemptionHeight, backgroundColor: '#E53935' }]} />
                          ) : null}
                        </View>
                        <Text style={styles.barLabel}>{item.month}</Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
            <Text style={styles.chartFooter}>
              {formatDate(openingDate)} | <Text style={{ color: netTransactions >= 0 ? '#00C896' : '#E53935', fontWeight: '600' }}>Net Trxs: {netTransactions >= 0 ? '+' : '-'}₹{formatCurrency(Math.abs(netTransactions))}</Text> | {formatDate(closingDate)}
            </Text>
          </View>
        ) : null}

        {/* Balance Summary */}
        <View style={styles.balanceSection}>
          <View style={styles.balanceRow}>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Opening Date</Text>
              <Text style={[styles.balanceDate, { color: '#E67E22' }]}>{formatDate(openingDate)}</Text>
              <Text style={styles.balanceSubLabel}>Opening Balance</Text>
              <Text style={styles.balanceValue}>₹{formatCurrency(data?.openingBalance || 0)}</Text>
            </View>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Closing Date</Text>
              <Text style={[styles.balanceDate, { color: '#00C896' }]}>{formatDate(closingDate)}</Text>
              <Text style={styles.balanceSubLabel}>Closing Balance</Text>
              <Text style={styles.balanceValue}>₹{formatCurrency(data?.closingBalance || 0)}</Text>
            </View>
          </View>
        </View>

        {/* Transactions During Period */}
        <View style={styles.transactionsSection}>
          <Text style={styles.sectionTitle}>Transactions During Period</Text>
          <View style={styles.transactionsRowThree}>
            <View style={styles.transactionCardThree}>
              <View style={styles.transactionIconRow}>
                <Feather name="trending-up" size={14} color="#00C896" />
                <Text style={styles.transactionLabelSmall}>Additions</Text>
              </View>
              <Text style={[styles.transactionValueSmall, { color: '#00C896' }]}>
                +₹{formatCurrency(data?.additions || 0)}
              </Text>
            </View>
            <View style={styles.transactionCardThree}>
              <View style={styles.transactionIconRow}>
                <Feather name="trending-down" size={14} color="#E53935" />
                <Text style={styles.transactionLabelSmall}>Redemptions</Text>
              </View>
              <Text style={[styles.transactionValueSmall, { color: '#E53935' }]}>
                -₹{formatCurrency(data?.redemptions || 0)}
              </Text>
            </View>
            <View style={styles.transactionCardThree}>
              <View style={styles.transactionIconRow}>
                <Feather name="git-pull-request" size={14} color={((data?.additions || 0) - (data?.redemptions || 0)) >= 0 ? '#00C896' : '#E53935'} />
                <Text style={styles.transactionLabelSmall}>Net In/Out</Text>
              </View>
              <Text style={[styles.transactionValueSmall, { color: ((data?.additions || 0) - (data?.redemptions || 0)) >= 0 ? '#00C896' : '#E53935' }]}>
                {((data?.additions || 0) - (data?.redemptions || 0)) >= 0 ? '+' : ''}₹{formatCurrency(Math.abs((data?.additions || 0) - (data?.redemptions || 0)))}
              </Text>
            </View>
          </View>
        </View>

        {/* Returns Cards: Absolute + Annualised (XIRR) — both shown for full clarity */}
        <View style={styles.returnsRow}>
          <LinearGradient
            colors={isPositiveAbs ? ['#00C896', '#00A67D'] : ['#E53935', '#C62828']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.xirrCard, styles.returnCardHalf]}
          >
            <View style={styles.xirrContent}>
              <View style={{ flex: 1 }}>
                <Text style={styles.xirrLabel}>Absolute Return</Text>
                <Text style={styles.xirrValue}>
                  {absoluteReturn >= 0 ? '+' : ''}{absoluteReturn.toFixed(2)}%
                </Text>
                <Text style={styles.xirrSubLabel}>{data?.daysDiff || 0} Days · Total Gain %</Text>
              </View>
            </View>
          </LinearGradient>

          <LinearGradient
            colors={isPositiveXIRR ? ['#00C896', '#00A67D'] : ['#E53935', '#C62828']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.xirrCard, styles.returnCardHalf]}
          >
            <View style={styles.xirrContent}>
              <View style={{ flex: 1 }}>
                <Text style={styles.xirrLabel}>Annualised (XIRR)</Text>
                <Text style={styles.xirrValue}>
                  {(data?.xirr || 0) >= 0 ? '+' : ''}{(data?.xirr || 0).toFixed(2)}%
                </Text>
                <Text style={styles.xirrSubLabel}>Per year, cashflow-adjusted</Text>
              </View>
            </View>
          </LinearGradient>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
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
    fontSize: 16,
    fontWeight: '500',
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
    fontSize: 14,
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
    fontSize: 13,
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
    fontSize: 12,
    color: "#333",
    fontWeight: "500",
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 15,
    textAlign: 'center',
  },
  dateSection: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  dateSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  dateSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  datePickersRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  datePickerContainer: {
    flex: 1,
  },
  dateLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  dateButtonText: {
    fontSize: 14,
    color: '#333',
  },
  chartSection: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  chartTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333',
  },
  chartLegend: {
    flexDirection: 'row',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    color: '#666',
  },
  chartContainer: {
    height: 150,
    marginVertical: Spacing.sm,
  },
  barsContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 140,
    paddingTop: 20,
    gap: 8,
  },
  barGroup: {
    alignItems: 'center',
    minWidth: 50,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 120,
  },
  bar: {
    width: 16,
    borderRadius: 3,
    minHeight: 4,
  },
  barLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 4,
  },
  chartFooter: {
    textAlign: 'center',
    fontSize: 11,
    color: '#666',
    marginTop: Spacing.xs,
  },
  balanceSection: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  balanceRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  balanceCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  balanceLabel: {
    fontSize: 11,
    color: '#666',
    marginBottom: 2,
  },
  balanceDate: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  balanceSubLabel: {
    fontSize: 11,
    color: '#666',
    marginTop: 4,
  },
  balanceValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  transactionsSection: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  transactionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  transactionsRowThree: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  transactionCard: {
    flex: 1,
  },
  transactionCardThree: {
    flex: 1,
    alignItems: 'center',
  },
  transactionIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 8,
  },
  transactionLabel: {
    fontSize: 12,
    color: '#666',
  },
  transactionLabelSmall: {
    fontSize: 11,
    color: '#666',
  },
  transactionValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  transactionValueSmall: {
    fontSize: 16,
    fontWeight: '700',
  },
  netInOutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  netInOutLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  netInOutValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  webDateInputsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.md,
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    padding: Spacing.md,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  webDateInputContainer: {
    flex: 1,
  },
  webDateLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 6,
  },
  refetchButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: PRIMARY_COLOR,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
  },
  refetchIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY_COLOR,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignSelf: 'flex-end',
  },
  refetchButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  applyDateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PRIMARY_COLOR,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 12,
  },
  applyDateButtonDisabled: {
    opacity: 0.6,
  },
  applyDateButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  xirrCard: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
  },
  returnsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.xs,
  },
  returnCardHalf: {
    flex: 1,
    marginHorizontal: Spacing.xs,
    padding: Spacing.md,
  },
  xirrContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  xirrLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 4,
  },
  xirrSubLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
  },
  xirrValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#fff',
  },
  xirrIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});

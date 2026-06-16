import React, { useState, useLayoutEffect, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import { Asset } from "expo-asset";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";
import { formatCurrency } from "@/lib/format-currency";

interface LedgerEntry {
  date: string;
  schemeName: string;
  schemeId: string;
  folio: string;
  debit: number;
  credit: number;
  balance: number;
  remarks: string;
  units: number;
  nav: number;
}

interface LedgerResponse {
  success: boolean;
  fy: string;
  entries: LedgerEntry[];
  totalCredit: number;
  totalDebit: number;
  openingBalance: number;
  netBalance: number;
  transactionCount: number;
  monthlySummary: { month: string; credit: number; debit: number }[];
}

const formatFullCurrency = (num: number): string => {
  if (num === 0) return "0.00";
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  return (isNegative ? "-" : "") + absNum.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDate = (dateStr: string): string => {
  if (!dateStr) return "";
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[0]}-${parts[1]}-${parts[2].slice(2)}`;
  }
  return dateStr;
};

const getCurrentFY = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  if (month >= 3) {
    return `${year}-${String(year + 1).slice(2)}`;
  }
  return `${year - 1}-${String(year).slice(2)}`;
};

const generateFYOptions = (): { label: string; value: string }[] => {
  const options: { label: string; value: string }[] = [
    { label: "All Years", value: "all" }
  ];
  
  const now = new Date();
  let startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  
  for (let i = 0; i <= 25; i++) {
    const year = startYear - i;
    const fyValue = `${year}-${String(year + 1).slice(2)}`;
    const fyLabel = `FY ${year}-${String(year + 1).slice(2)}`;
    options.push({ label: fyLabel, value: fyValue });
  }
  
  return options;
};

export default function FYLedgersScreen({ swpOnly = false }: { swpOnly?: boolean } = {}) {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId, selectedMemberName } = useFamily();

  const [selectedFY, setSelectedFY] = useState<string>(getCurrentFY());
  const [data, setData] = useState<LedgerResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFYPicker, setShowFYPicker] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [logoDataUri, setLogoDataUri] = useState<string>('');

  useEffect(() => {
    (async () => {
      try {
        if (Platform.OS === 'web') {
          const asset = Asset.fromModule(require('../../assets/images/company-logo.png'));
          const res = await fetch(asset.uri);
          const blob = await res.blob();
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === 'string') setLogoDataUri(reader.result);
          };
          reader.readAsDataURL(blob);
        } else {
          const asset = Asset.fromModule(require('../../assets/images/company-logo.png'));
          await asset.downloadAsync();
          const uri = asset.localUri || asset.uri;
          if (uri) {
            const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
            setLogoDataUri(`data:image/png;base64,${base64}`);
          }
        }
      } catch (e) {
        console.warn('Logo load failed for PDF', e);
      }
    })();
  }, []);
  const ITEMS_PER_PAGE = 25;

  const fyOptions = useMemo(() => generateFYOptions(), []);

  const paginatedEntries = useMemo(() => {
    if (!data?.entries) return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    const end = start + ITEMS_PER_PAGE;
    return data.entries.slice(start, end);
  }, [data?.entries, currentPage]);

  const totalPages = useMemo(() => {
    if (!data?.entries) return 1;
    return Math.ceil(data.entries.length / ITEMS_PER_PAGE);
  }, [data?.entries]);

  const fetchLedger = useCallback(async () => {
    if (!user?.usr || !user?.pwd) return;

    setIsLoading(true);
    setError(null);
    setCurrentPage(1);

    try {
      const params: Record<string, string> = {
        usr: user.usr,
        pwd: user.pwd,
        fy: selectedFY,
      };

      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) params.group_id = String(groupId);
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        params.invid = String(selectedMemberId);
      }

      if (swpOnly) {
        params.swp_only = '1';
      }
      const queryString = new URLSearchParams(params).toString();
      const baseUrl = getApiUrl().replace(/\/$/, '');
      const response = await fetch(`${baseUrl}/api/fy-ledger?${queryString}`);
      const result = await response.json();

      if (result.success) {
        setData(result);
      } else {
        setError(result.message || "Failed to load ledger");
      }
    } catch (err) {
      setError("Failed to connect to server");
    } finally {
      setIsLoading(false);
    }
  }, [user, selectedFY, selectedMemberId, groupId, swpOnly]);

  useLayoutEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  const generatePDF = useCallback(async () => {
    if (!data || data.entries.length === 0) return;

    const fyLabel = selectedFY === 'all' ? 'All Years' : `FY ${selectedFY}`;
    const reportTitle = swpOnly ? 'SWP Ledger' : 'Investment Ledger';
    
    let tableRows = data.entries.map((entry, index) => `
      <tr style="background-color: ${index % 2 === 0 ? '#fff' : '#f8f9fa'};">
        <td style="font-size: 9px; padding: 6px 4px; white-space: nowrap;">${formatDate(entry.date)}</td>
        <td style="font-size: 9px; padding: 6px 4px; max-width: 150px;">${entry.schemeName.substring(0, 35)}${entry.schemeName.length > 35 ? '...' : ''}</td>
        <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: #E53935;">${entry.debit > 0 ? '₹' + formatFullCurrency(entry.debit) : '-'}</td>
        <td style="text-align: right; font-size: 9px; padding: 6px 4px; color: #00C896;">${entry.credit > 0 ? '₹' + formatFullCurrency(entry.credit) : '-'}</td>
        <td style="text-align: right; font-size: 9px; padding: 6px 4px; font-weight: 500;">₹${formatFullCurrency(entry.balance)}</td>
        <td style="font-size: 9px; padding: 6px 4px; text-align: center;">${entry.remarks}</td>
      </tr>
    `).join('');

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>${reportTitle} - ${fyLabel}</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; color: #333; }
          .header { display: flex; align-items: center; margin-bottom: 20px; border-bottom: 2px solid #0A4D68; padding-bottom: 15px; }
          .logo { width: 60px; height: 60px; margin-right: 15px; }
          .company-info { flex: 1; }
          .company-name { font-size: 18px; font-weight: bold; color: #0A4D68; }
          .company-tagline { font-size: 10px; color: #666; }
          .report-title { text-align: center; font-size: 16px; font-weight: bold; color: #0A4D68; margin: 20px 0 10px; }
          .report-subtitle { text-align: center; font-size: 12px; color: #666; margin-bottom: 20px; }
          .summary-box { background: linear-gradient(135deg, #0A4D68, #0D6E8F); color: white; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
          .summary-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
          .summary-label { font-size: 11px; opacity: 0.9; }
          .summary-value { font-size: 14px; font-weight: bold; }
          table { width: 100%; border-collapse: collapse; font-size: 10px; }
          th { background: #0A4D68; color: white; padding: 8px 4px; text-align: left; font-size: 10px; }
          td { padding: 6px 4px; border-bottom: 1px solid #eee; }
          .totals-row { background: #f0f0f0; font-weight: bold; }
          .footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 9px; color: #666; text-align: center; }
        </style>
      </head>
      <body>
        <div class="header">
          ${logoDataUri ? `<img src="${logoDataUri}" class="logo" alt="Logo" />` : ''}
          <div class="company-info">
            <div class="company-name">Durga Financial Services</div>
            <div class="company-tagline">AMFI Registered Mutual Fund Distributor</div>
            <div style="font-size: 9px; color: #666; margin-top: 4px;">Your Trusted Wealth Partner</div>
          </div>
        </div>

        <div class="report-title">${reportTitle} - ${fyLabel}</div>
        <div class="report-subtitle">Generated on ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>

        <div class="summary-box">
          <div class="summary-row">
            <div>
              <div class="summary-label">Total Investments (Credit)</div>
              <div class="summary-value">₹${formatFullCurrency(data.totalCredit)}</div>
            </div>
            <div style="text-align: right;">
              <div class="summary-label">Total Withdrawals (Debit)</div>
              <div class="summary-value">₹${formatFullCurrency(data.totalDebit)}</div>
            </div>
          </div>
          <div class="summary-row">
            <div>
              <div class="summary-label">Net Investment (This FY)</div>
              <div class="summary-value">₹${formatFullCurrency(data.netBalance)}</div>
            </div>
            <div style="text-align: right;">
              <div class="summary-label">Total Transactions</div>
              <div class="summary-value">${data.transactionCount}</div>
            </div>
          </div>
          <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,0.25); display: flex; justify-content: space-between; align-items: center;">
            <div class="summary-label">C/f Net Investments</div>
            <div class="summary-value">₹${formatFullCurrency(data.openingBalance + data.netBalance)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 70px;">Date</th>
              <th>Scheme Name</th>
              <th style="text-align: right; width: 80px;">Debit</th>
              <th style="text-align: right; width: 80px;">Credit</th>
              <th style="text-align: right; width: 90px;">Balance</th>
              <th style="text-align: center; width: 70px;">Remarks</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr class="totals-row">
              <td colspan="2" style="font-size: 10px;">TOTAL</td>
              <td style="text-align: right; font-size: 10px; color: #E53935;">₹${formatFullCurrency(data.totalDebit)}</td>
              <td style="text-align: right; font-size: 10px; color: #00C896;">₹${formatFullCurrency(data.totalCredit)}</td>
              <td style="text-align: right; font-size: 10px;">₹${formatFullCurrency(data.netBalance)}</td>
              <td></td>
            </tr>
          </tbody>
        </table>

        <div style="margin-top: 15px; padding: 10px; background: #f8f9fa; border-radius: 6px; font-size: 9px;">
          <div style="font-weight: bold; margin-bottom: 6px; color: #0A4D68;">TYPE LEGEND</div>
          <div style="display: flex; flex-wrap: wrap; gap: 10px;">
            <span><b>B/F</b> = Brought Forward</span>
            <span><b>P</b> = Purchase</span>
            <span><b>N</b> = New Purchase</span>
            <span><b>R</b> = Redemption</span>
            <span><b>SIP</b> = Systematic Investment</span>
            <span><b>STP</b> = Systematic Transfer</span>
            <span><b>SWP</b> = Systematic Withdrawal</span>
            <span><b>S</b> = Switch</span>
            <span><b>D</b> = Dividend Reinvest</span>
            <span><b>W</b> = Withdrawal</span>
          </div>
        </div>

        <div style="margin-top: 25px; padding: 14px; border: 1px solid #0A4D68; border-radius: 6px; background: #f5fafc;">
          <div style="display: flex; align-items: flex-start; gap: 12px;">
            ${logoDataUri ? `<img src="${logoDataUri}" style="width: 48px; height: 48px; object-fit: contain;" alt="Logo" />` : ''}
            <div style="flex: 1; font-size: 10px; color: #333; line-height: 1.6;">
              <div style="font-size: 12px; font-weight: bold; color: #0A4D68; margin-bottom: 4px;">Durga Financial Services</div>
              <div><b>AMFI Registered Mutual Fund Distributor</b> &nbsp;|&nbsp; ARN: 123456</div>
              <div><b>Address:</b> 2nd Floor, Wealth Plaza, M.G. Road, New Delhi - 110001</div>
              <div><b>Phone:</b> +91 98765 43210 &nbsp;|&nbsp; <b>Email:</b> info@durgafinancial.com</div>
              <div><b>Website:</b> www.durgafinancial.com</div>
            </div>
          </div>
        </div>

        <div class="footer" style="margin-top: 15px;">
          <p style="margin: 4px 0;">This is a system generated report and does not require a signature.</p>
          <p style="margin: 4px 0; font-style: italic; color: #888;">Mutual Fund investments are subject to market risks. Please read all scheme related documents carefully before investing. Past performance is not indicative of future returns.</p>
          <p style="margin: 4px 0; color: #aaa; font-size: 8px;">Report generated on ${new Date().toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} &nbsp;|&nbsp; &copy; ${new Date().getFullYear()} Durga Financial Services. All rights reserved.</p>
        </div>
      </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `${reportTitle} - ${fyLabel}` });
    } catch (err) {
      console.error("PDF generation error:", err);
    }
  }, [data, selectedFY, swpOnly]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={generatePDF} style={{ padding: 8, marginRight: -4 }}>
          <Feather name="download" size={22} color="#0A4D68" />
        </Pressable>
      ),
    });
  }, [navigation, generatePDF]);

  const selectedFYLabel = fyOptions.find(o => o.value === selectedFY)?.label || selectedFY;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.md,
          paddingBottom: insets.bottom + Spacing.xl,
          paddingHorizontal: Spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing.md, borderRadius: 8, borderWidth: 1, gap: Spacing.sm, marginBottom: Spacing.md, backgroundColor: theme.cardBackground, borderColor: theme.border }}>
          <Feather name="user" size={18} color="#0A4D68" />
          <Text style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>
            {selectedMemberName || user?.invname || "Client"}
          </Text>
        </View>

        {/* FY Selector */}
        <View style={[styles.selectorCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Text style={[styles.selectorLabel, { color: theme.textSecondary }]}>Select Financial Year</Text>
          <View style={styles.fyOptionsRow}>
            <Pressable
              style={[
                styles.fyOption,
                selectedFY === 'all' && styles.fyOptionSelected,
                { borderColor: selectedFY === 'all' ? '#0A4D68' : theme.border }
              ]}
              onPress={() => setSelectedFY('all')}
            >
              <View style={[styles.radioOuter, selectedFY === 'all' && styles.radioOuterSelected]}>
                {selectedFY === 'all' && <View style={styles.radioInner} />}
              </View>
              <Text style={[styles.fyOptionText, { color: selectedFY === 'all' ? '#0A4D68' : theme.text }]}>All Years</Text>
            </Pressable>

            <Pressable
              style={[
                styles.fyOption,
                styles.fyDropdownOption,
                selectedFY !== 'all' && styles.fyOptionSelected,
                { borderColor: selectedFY !== 'all' ? '#0A4D68' : theme.border }
              ]}
              onPress={() => setShowFYPicker(!showFYPicker)}
            >
              <View style={[styles.radioOuter, selectedFY !== 'all' && styles.radioOuterSelected]}>
                {selectedFY !== 'all' && <View style={styles.radioInner} />}
              </View>
              <Text style={[styles.fyOptionText, { color: selectedFY !== 'all' ? '#0A4D68' : theme.text }]}>
                {selectedFY !== 'all' ? `FY ${selectedFY}` : 'Select FY'}
              </Text>
              <Feather name={showFYPicker ? "chevron-up" : "chevron-down"} size={18} color={theme.textSecondary} />
            </Pressable>
          </View>

          {showFYPicker && (
            <View style={[styles.fyPickerContainer, { borderColor: theme.border }]}>
              <ScrollView style={styles.fyPickerScroll} nestedScrollEnabled>
                {fyOptions.filter(o => o.value !== 'all').map((option) => (
                  <Pressable
                    key={option.value}
                    style={[
                      styles.fyPickerItem,
                      selectedFY === option.value && { backgroundColor: '#E8F4F8' }
                    ]}
                    onPress={() => {
                      setSelectedFY(option.value);
                      setShowFYPicker(false);
                    }}
                  >
                    <Text style={[
                      styles.fyPickerItemText,
                      { color: selectedFY === option.value ? '#0A4D68' : theme.text }
                    ]}>
                      {option.label}
                    </Text>
                    {selectedFY === option.value && (
                      <Feather name="check" size={18} color="#0A4D68" />
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </View>

        {/* Loading State */}
        {isLoading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#0A4D68" />
            <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading ledger...</Text>
          </View>
        )}

        {/* Error State */}
        {error && !isLoading && (
          <View style={[styles.errorCard, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
            <Feather name="alert-circle" size={24} color="#E53935" />
            <Text style={styles.errorText}>{error}</Text>
            <Pressable style={styles.retryButton} onPress={fetchLedger}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        )}

        {/* Summary Card */}
        {data && !isLoading && (
          <>
            <LinearGradient
              colors={['#0A4D68', '#0D6E8F']}
              style={styles.summaryCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={styles.summaryHeader}>
                <Feather name="book-open" size={24} color="rgba(255,255,255,0.9)" />
                <Text style={styles.summaryTitle}>{selectedFYLabel}</Text>
              </View>
              <View style={styles.summaryRow}>
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total Credit</Text>
                  <Text style={[styles.summaryValue, { color: '#90EE90' }]}>₹{formatCurrency(data.totalCredit)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Total Debit</Text>
                  <Text style={[styles.summaryValue, { color: '#FFB6C1' }]}>₹{formatCurrency(data.totalDebit)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryItem}>
                  <Text style={styles.summaryLabel}>Net Invested</Text>
                  <Text style={styles.summaryValue}>₹{formatCurrency(data.netBalance)}</Text>
                </View>
              </View>
              <View style={styles.carryForwardRow}>
                <Text style={styles.carryForwardLabel}>C/f Net Investments</Text>
                <Text style={styles.carryForwardValue}>₹{formatCurrency(data.openingBalance + data.netBalance)}</Text>
              </View>
              <View style={styles.txnCountBadge}>
                <Text style={styles.txnCountText}>{data.transactionCount} Transactions</Text>
              </View>
            </LinearGradient>

            {/* Passbook Table */}
            <View style={[styles.tableCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Text style={[styles.tableTitle, { color: theme.text }]}>Transaction Details</Text>
              
              {/* Table Header */}
              <View style={styles.tableHeader}>
                <Text style={[styles.tableHeaderCell, styles.dateCol]}>Date</Text>
                <Text style={[styles.tableHeaderCell, styles.schemeCol]}>Scheme</Text>
                <Text style={[styles.tableHeaderCell, styles.amountCol]}>Debit</Text>
                <Text style={[styles.tableHeaderCell, styles.amountCol]}>Credit</Text>
                <Text style={[styles.tableHeaderCell, styles.balanceCol]}>Balance</Text>
                <Text style={[styles.tableHeaderCell, styles.remarksCol]}>Type</Text>
              </View>

              {/* Table Body */}
              {data.entries.length === 0 ? (
                <View style={styles.emptyTable}>
                  <Feather name="inbox" size={32} color={theme.textSecondary} />
                  <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No transactions found</Text>
                </View>
              ) : (
                paginatedEntries.map((entry, index) => (
                  <View
                    key={`${entry.date}-${entry.schemeName}-${index}`}
                    style={[
                      styles.tableRow,
                      { backgroundColor: index % 2 === 0 ? theme.cardBackground : theme.backgroundRoot }
                    ]}
                  >
                    <View style={styles.dateCol}>
                      <Text style={[styles.tableCell, { color: theme.textSecondary, fontSize: 10 }]} numberOfLines={1}>
                        {entry.date.split('-').slice(0, 2).join('-')}
                      </Text>
                      <Text style={[styles.tableCell, { color: theme.textSecondary, fontSize: 10 }]} numberOfLines={1}>
                        {entry.date.split('-')[2]}
                      </Text>
                    </View>
                    <View style={styles.schemeCol}>
                      <Pressable
                        onPress={() => {
                          if (entry.schemeId) {
                            navigation.navigate('SchemeDetails' as never, { 
                              schmId: entry.schemeId,
                              schemeName: entry.schemeName,
                            } as never);
                          }
                        }}
                      >
                        <Text style={[styles.tableCell, { color: entry.schemeId ? theme.primary : theme.text }]} numberOfLines={2}>
                          {entry.schemeName}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          navigation.navigate('SOADetails' as never, { 
                            folio: entry.folio, 
                            schemeName: entry.schemeName,
                            costValue: '0',
                            currentValue: '0'
                          } as never);
                        }}
                      >
                        <Text style={[styles.folioText, { color: theme.primary }]}>
                          {entry.folio}
                        </Text>
                      </Pressable>
                    </View>
                    <Text style={[styles.tableCell, styles.amountCol, { color: entry.debit > 0 ? '#E53935' : theme.textSecondary }]}>
                      {entry.debit > 0 ? formatCurrency(entry.debit) : '-'}
                    </Text>
                    <Text style={[styles.tableCell, styles.amountCol, { color: entry.credit > 0 ? '#00C896' : theme.textSecondary }]}>
                      {entry.credit > 0 ? formatCurrency(entry.credit) : '-'}
                    </Text>
                    <Text style={[styles.tableCell, styles.balanceCol, { color: theme.text, fontWeight: '500' }]}>
                      {formatCurrency(entry.balance)}
                    </Text>
                    <Text style={[styles.tableCell, styles.remarksCol, { color: theme.textSecondary }]} numberOfLines={1}>
                      {entry.remarks}
                    </Text>
                  </View>
                ))
              )}

              {/* Pagination Controls */}
              {data.entries.length > ITEMS_PER_PAGE && (
                <View style={styles.paginationContainer}>
                  <Text style={[styles.paginationInfo, { color: theme.textSecondary }]}>
                    Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1}-{Math.min(currentPage * ITEMS_PER_PAGE, data.entries.length)} of {data.entries.length}
                  </Text>
                  <View style={styles.paginationButtons}>
                    <Pressable
                      style={[styles.pageButton, currentPage === 1 && styles.pageButtonDisabled]}
                      onPress={() => setCurrentPage(1)}
                      disabled={currentPage === 1}
                    >
                      <Feather name="chevrons-left" size={18} color={currentPage === 1 ? '#ccc' : '#0A4D68'} />
                    </Pressable>
                    <Pressable
                      style={[styles.pageButton, currentPage === 1 && styles.pageButtonDisabled]}
                      onPress={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >
                      <Feather name="chevron-left" size={18} color={currentPage === 1 ? '#ccc' : '#0A4D68'} />
                    </Pressable>
                    <View style={styles.pageIndicator}>
                      <Text style={[styles.pageText, { color: theme.text }]}>
                        {currentPage} / {totalPages}
                      </Text>
                    </View>
                    <Pressable
                      style={[styles.pageButton, currentPage === totalPages && styles.pageButtonDisabled]}
                      onPress={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                    >
                      <Feather name="chevron-right" size={18} color={currentPage === totalPages ? '#ccc' : '#0A4D68'} />
                    </Pressable>
                    <Pressable
                      style={[styles.pageButton, currentPage === totalPages && styles.pageButtonDisabled]}
                      onPress={() => setCurrentPage(totalPages)}
                      disabled={currentPage === totalPages}
                    >
                      <Feather name="chevrons-right" size={18} color={currentPage === totalPages ? '#ccc' : '#0A4D68'} />
                    </Pressable>
                  </View>
                </View>
              )}

              {/* Totals Row */}
              {data.entries.length > 0 && (
                <View style={[styles.tableRow, styles.totalsRow]}>
                  <Text style={[styles.tableCell, styles.dateCol, styles.totalLabel]}>TOTAL</Text>
                  <Text style={[styles.tableCell, styles.schemeCol]} />
                  <Text style={[styles.tableCell, styles.amountCol, styles.totalValue, { color: '#E53935' }]}>
                    {formatCurrency(data.totalDebit)}
                  </Text>
                  <Text style={[styles.tableCell, styles.amountCol, styles.totalValue, { color: '#00C896' }]}>
                    {formatCurrency(data.totalCredit)}
                  </Text>
                  <Text style={[styles.tableCell, styles.balanceCol, styles.totalValue]}>
                    {formatCurrency(data.netBalance)}
                  </Text>
                  <Text style={[styles.tableCell, styles.remarksCol]} />
                </View>
              )}

              {/* Type Legend */}
              {data.entries.length > 0 && (
                <View style={[styles.legendContainer, { borderTopColor: theme.border }]}>
                  <Text style={[styles.legendTitle, { color: theme.text }]}>Type Legend</Text>
                  <View style={styles.legendGrid}>
                    {[
                      { code: 'B/F', label: 'Brought Forward' },
                      { code: 'P', label: 'Purchase' },
                      { code: 'N', label: 'New Purchase' },
                      { code: 'R', label: 'Redemption' },
                      { code: 'SIP', label: 'Systematic Investment' },
                      { code: 'STP', label: 'Systematic Transfer' },
                      { code: 'SWP', label: 'Systematic Withdrawal' },
                      { code: 'S', label: 'Switch' },
                      { code: 'D', label: 'Dividend Reinvest' },
                      { code: 'W', label: 'Withdrawal' },
                    ].map((item) => (
                      <View key={item.code} style={styles.legendItem}>
                        <View style={[styles.legendBadge, { backgroundColor: theme.backgroundRoot, borderColor: theme.border }]}>
                          <Text style={[styles.legendCode, { color: theme.primary }]}>{item.code}</Text>
                        </View>
                        <Text style={[styles.legendLabel, { color: theme.textSecondary }]}>{item.label}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}
            </View>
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
  scrollView: {
    flex: 1,
  },
  selectorCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  selectorLabel: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: Spacing.sm,
  },
  fyOptionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  fyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    gap: Spacing.sm,
  },
  fyDropdownOption: {
    flex: 1,
    justifyContent: 'space-between',
  },
  fyOptionSelected: {
    backgroundColor: '#E8F4F8',
  },
  fyOptionText: {
    fontSize: 14,
    fontWeight: '500',
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ccc',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioOuterSelected: {
    borderColor: '#0A4D68',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#0A4D68',
  },
  fyPickerContainer: {
    marginTop: Spacing.sm,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    maxHeight: 200,
  },
  fyPickerScroll: {
    maxHeight: 200,
  },
  fyPickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eee',
  },
  fyPickerItemText: {
    fontSize: 14,
  },
  loadingContainer: {
    paddingVertical: Spacing.xl * 2,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  errorText: {
    fontSize: 14,
    color: '#E53935',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#0A4D68',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  summaryCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  summaryLabel: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
  txnCountBadge: {
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.sm,
  },
  carryForwardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingVertical: 10,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.md,
  },
  carryForwardLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.9)',
    flexShrink: 1,
    marginRight: Spacing.sm,
  },
  carryForwardValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
  },
  txnCountText: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: '500',
  },
  tableCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tableTitle: {
    fontSize: 16,
    fontWeight: '600',
    padding: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#0A4D68',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  tableHeaderCell: {
    fontSize: 11,
    fontWeight: '600',
    color: '#fff',
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eee',
    alignItems: 'center',
  },
  tableCell: {
    fontSize: 12,
  },
  dateCol: {
    width: 60,
    textAlign: 'left',
    paddingLeft: 4,
  },
  schemeCol: {
    flex: 1,
    paddingHorizontal: 4,
  },
  amountCol: {
    width: 55,
    textAlign: 'right',
  },
  balanceCol: {
    width: 60,
    textAlign: 'right',
  },
  remarksCol: {
    width: 55,
    textAlign: 'center',
  },
  folioText: {
    fontSize: 10,
    marginTop: 2,
  },
  emptyTable: {
    paddingVertical: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyText: {
    fontSize: 14,
  },
  totalsRow: {
    backgroundColor: '#f5f5f5',
    borderBottomWidth: 0,
  },
  totalLabel: {
    fontWeight: '700',
    color: '#333',
  },
  totalValue: {
    fontWeight: '700',
  },
  paginationContainer: {
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#eee',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  paginationInfo: {
    fontSize: 12,
  },
  paginationButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  pageButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#0A4D68',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  pageButtonDisabled: {
    borderColor: '#ccc',
    backgroundColor: '#f5f5f5',
  },
  pageIndicator: {
    paddingHorizontal: Spacing.md,
  },
  pageText: {
    fontSize: 14,
    fontWeight: '600',
  },
  legendContainer: {
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.sm,
    borderTopWidth: 1,
    marginTop: Spacing.xs,
  },
  legendTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legendGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: '45%',
  },
  legendBadge: {
    minWidth: 32,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
  },
  legendCode: {
    fontSize: 10,
    fontWeight: '700',
  },
  legendLabel: {
    fontSize: 11,
    flexShrink: 1,
  },
});

import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator, Pressable, Share, Image, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useRoute } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { Feather } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type Transaction = {
  txndate: string;
  txnnature: string;
  amount: string;
  units: string;
  rate: string;
  balunits?: string;
};

type SOAData = {
  success: boolean;
  folio: string;
  schemeName?: string;
  transactions: Transaction[];
  balunits?: string;
  latestnav?: string;
  latestnavdate?: string;
  costValue?: string;
  currentValue?: string;
};

function parseNumber(value: string | number | undefined): number {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return value;
  const cleaned = value.replace(/,/g, '').replace(/%/g, '').trim();
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : num;
}

function formatAmount(value: number): string {
  const absValue = Math.abs(value);
  if (absValue >= 10000000) {
    return `${(absValue / 10000000).toFixed(2)} Cr`;
  } else if (absValue >= 100000) {
    return `${(absValue / 100000).toFixed(2)} L`;
  } else if (absValue >= 1000) {
    return `${(absValue / 1000).toFixed(2)} K`;
  }
  return absValue.toFixed(2);
}

function formatIndianNumber(value: number): string {
  const absValue = Math.abs(value);
  const formatted = absValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return formatted;
}

function formatShortDate(dateStr: string): string {
  if (!dateStr) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  
  const day = parseInt(parts[0], 10);
  const monthStr = parts[1];
  const year = parts[2].slice(-2);
  
  const suffix = (day === 1 || day === 21 || day === 31) ? "st" : 
                 (day === 2 || day === 22) ? "nd" : 
                 (day === 3 || day === 23) ? "rd" : "th";
  
  return `${day}${suffix} ${monthStr} ${year}`;
}

function abbreviateTxnType(txnNature: string): string {
  if (!txnNature) return "";
  const upper = txnNature.toUpperCase();
  if (upper.includes('PURCHASE')) return 'Pur';
  if (upper.includes('REDEMPTION')) return 'Red';
  if (upper.includes('SIP')) return 'SIP';
  if (upper.includes('DIVIDEND')) return 'Div';
  return txnNature;
}

export default function SOADetailsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();
  const route = useRoute<any>();
  const { folio, schemeName, costValue: passedCostValue, currentValue: passedCurrentValue } = route.params || {};

  const { data, isLoading, isError } = useQuery<SOAData>({
    queryKey: ['/api/soa', user?.usr, folio],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || !folio) {
        throw new Error("Missing credentials or folio");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/soa", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("folio", folio);
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch SOA");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd && !!folio,
  });

  const handleDownloadPDF = async () => {
    try {
      const transactions = data?.transactions || [];
      const costVal = parseNumber(passedCostValue || data?.costValue);
      const currVal = parseNumber(passedCurrentValue || data?.currentValue);
      const nav = parseNumber(data?.latestnav);

      const isPositive = (txn: Transaction): boolean => {
        const nature = txn.txnnature?.toUpperCase() || '';
        return nature.includes('PURCHASE') || nature.includes('SIP') || nature.includes('DIVIDEND REINVESTED');
      };

      let tableRows = '';
      let pdfRunningBalance = 0;
      transactions.forEach((txn) => {
        const amount = parseNumber(txn.amount);
        const units = parseNumber(txn.units);
        const positive = isPositive(txn);
        
        // Calculate running balance: add for purchases, subtract for redemptions
        if (positive) {
          pdfRunningBalance += units;
        } else {
          pdfRunningBalance -= units;
        }
        
        const color = positive ? '#00C896' : '#E53935';
        tableRows += `
          <tr>
            <td>${formatShortDate(txn.txndate)}</td>
            <td style="color: ${color}">${abbreviateTxnType(txn.txnnature)}</td>
            <td style="color: ${color}">${positive ? '+' : '-'}₹${formatIndianNumber(amount)}</td>
            <td style="color: ${color}">${positive ? '+' : '-'}${units.toFixed(3)}</td>
            <td>${pdfRunningBalance.toFixed(3)}</td>
          </tr>
        `;
      });

      const html = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            .header { text-align: center; margin-bottom: 20px; }
            .logo { font-size: 18px; font-weight: bold; color: #0A4D68; margin-bottom: 5px; }
            .subtitle { font-size: 12px; color: #666; }
            .title { font-size: 16px; font-weight: bold; margin: 20px 0 5px; text-align: center; }
            .folio { font-size: 14px; font-weight: 600; margin-bottom: 5px; text-align: center; }
            .scheme { font-size: 14px; color: #666; margin-bottom: 20px; text-align: center; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th { background: #0A4D68; color: white; padding: 8px 4px; text-align: left; }
            td { padding: 8px 4px; border-bottom: 1px solid #eee; }
            .summary { display: flex; justify-content: space-around; margin: 20px 0; padding: 15px; background: #f5f5f5; }
            .summary-item { text-align: center; }
            .summary-label { font-size: 11px; color: #666; }
            .summary-value { font-size: 14px; font-weight: bold; }
            .disclaimer { font-size: 9px; color: #999; margin-top: 20px; font-style: italic; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="subtitle">Mutual Fund Distributor | AMFI Registered</div>
            <div class="subtitle">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          <div class="title">Statement of Account</div>
          <div class="folio">Folio # ${folio}</div>
          ${schemeName ? `<div class="scheme">${schemeName}</div>` : ''}
          <table>
            <tr>
              <th>Date</th>
              <th>Trx Type</th>
              <th>Trx Amt(Rs)</th>
              <th>Units</th>
              <th>Unit Bal</th>
            </tr>
            ${tableRows}
          </table>
          <div class="summary">
            <div class="summary-item">
              <div class="summary-label">Cost Value</div>
              <div class="summary-value">₹${formatIndianNumber(costVal)}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Current Value</div>
              <div class="summary-value" style="color: ${currVal >= costVal ? '#00C896' : '#E53935'}">₹${formatIndianNumber(currVal)}</div>
            </div>
            <div class="summary-item">
              <div class="summary-label">Latest NAV</div>
              <div class="summary-value">₹${nav.toFixed(2)}</div>
            </div>
          </div>
          <div class="disclaimer">
            Disclaimer: This is a computer generated Statement and may have any discrepancy by virtue of delayed data transfer or any technical glitch. You are requested to verify this SOA with your actual transactions and report us for any discrepancy immediately.
          </div>
        </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = `SOA_${folio}.pdf`;
        link.click();
      } else {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  };

  const transactions = data?.transactions || [];
  const costVal = parseNumber(passedCostValue || data?.costValue);
  const currVal = parseNumber(passedCurrentValue || data?.currentValue);
  const latestNav = parseNumber(data?.latestnav);

  const isPositiveTransaction = (txn: Transaction): boolean => {
    const nature = txn.txnnature?.toUpperCase() || '';
    return nature.includes('PURCHASE') || 
           nature.includes('SWITCH_IN') || 
           nature.includes('SWITCH-IN') ||
           nature.includes('DIV_REINVEST') ||
           nature.includes('DIVIDEND REINVEST');
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.sm,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
    >
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading statement...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load statement
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.statementCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          {/* Company Header */}
          <View style={[styles.companyHeader, { borderBottomColor: theme.border }]}>
            <Image
              source={require("../../assets/images/company-logo.png")}
              style={styles.companyLogo}
              resizeMode="contain"
            />
            <View style={styles.companyInfo}>
              <ThemedText style={[styles.companyName, { color: theme.primary }]}>
                Durga Financial Services
              </ThemedText>
              <ThemedText style={[styles.companyDetails, { color: theme.textSecondary }]}>
                Mutual Fund Distributor | AMFI Registered
              </ThemedText>
              <ThemedText style={[styles.companyDetails, { color: theme.textSecondary }]}>
                +91 98765 43210 | info@durgafinancial.com
              </ThemedText>
            </View>
          </View>

          {/* Title Row */}
          <View style={styles.titleSection}>
            <ThemedText style={[styles.soaTitle, { color: theme.text }]}>
              Statement of Account
            </ThemedText>
            <ThemedText style={[styles.folioSubtitle, { color: theme.text }]}>
              Folio # {folio}
            </ThemedText>
            {schemeName ? (
              <ThemedText style={[styles.schemeName, { color: theme.textSecondary }]} numberOfLines={2}>
                {schemeName}
              </ThemedText>
            ) : null}
            <Pressable 
              onPress={handleDownloadPDF}
              style={({ pressed }) => [
                styles.shareButton, 
                { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }
              ]}
            >
              <Feather name="file-text" size={16} color="#fff" />
              <ThemedText style={styles.shareButtonText}>Download</ThemedText>
            </Pressable>
          </View>

          {/* Table Header */}
          <View style={[styles.tableHeader, { backgroundColor: theme.primary }]}>
            <ThemedText style={[styles.tableHeaderCell, styles.dateCol]}>Date</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.typeCol]}>Trx Type</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.amtCol]}>Trx Amt(Rs)</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.unitsCol]}>Units</ThemedText>
            <ThemedText style={[styles.tableHeaderCell, styles.balCol]}>Unit Bal</ThemedText>
          </View>

          {/* Transaction Rows */}
          {transactions.length === 0 ? (
            <View style={styles.noTransactions}>
              <ThemedText style={[styles.noTransactionsText, { color: theme.textSecondary }]}>
                No transactions found
              </ThemedText>
            </View>
          ) : (
            (() => {
              let runningBalance = 0;
              return transactions.map((txn, index) => {
                const amount = parseNumber(txn.amount);
                const units = parseNumber(txn.units);
                const isPositive = isPositiveTransaction(txn);
                
                // Calculate running balance: add for purchases, subtract for redemptions
                if (isPositive) {
                  runningBalance += units;
                } else {
                  runningBalance -= units;
                }
                
                const rowBg = index % 2 === 0 ? theme.cardBackground : `${theme.border}40`;

                return (
                  <View
                    key={`${txn.txndate}-${index}`}
                    style={[styles.tableRow, { backgroundColor: rowBg }]}
                  >
                    <ThemedText style={[styles.tableCell, styles.dateCol, { color: theme.text }]}>
                      {formatShortDate(txn.txndate)}
                    </ThemedText>
                    <ThemedText 
                      style={[styles.tableCell, styles.typeCol, { color: isPositive ? theme.success : theme.danger }]}
                      numberOfLines={1}
                    >
                      {abbreviateTxnType(txn.txnnature)}
                    </ThemedText>
                    <ThemedText style={[styles.tableCell, styles.amtCol, { color: isPositive ? theme.success : theme.danger }]}>
                      {isPositive ? '+' : '-'}₹{formatIndianNumber(amount)}
                    </ThemedText>
                    <ThemedText style={[styles.tableCell, styles.unitsCol, { color: isPositive ? theme.success : theme.danger }]}>
                      {isPositive ? '+' : '-'}{units.toFixed(3)}
                    </ThemedText>
                    <ThemedText style={[styles.tableCell, styles.balCol, { color: theme.text }]}>
                      {runningBalance.toFixed(3)}
                    </ThemedText>
                  </View>
                );
              });
            })()
          )}

          {/* Summary Row */}
          <View style={[styles.summarySection, { backgroundColor: `${theme.primary}10`, borderTopColor: theme.border }]}>
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Cost Value
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                ₹{formatIndianNumber(costVal)}
              </ThemedText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Current Value
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: currVal >= costVal ? theme.success : theme.danger }]}>
                ₹{formatIndianNumber(currVal)}
              </ThemedText>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>
                Latest NAV
              </ThemedText>
              <ThemedText style={[styles.summaryValue, { color: theme.text }]}>
                ₹{latestNav.toFixed(2)}
              </ThemedText>
            </View>
          </View>

          {/* Disclaimer */}
          <View style={[styles.disclaimerSection, { borderTopColor: theme.border }]}>
            <ThemedText style={[styles.disclaimerTitle, { color: theme.textSecondary }]}>
              Disclaimer:
            </ThemedText>
            <ThemedText style={[styles.disclaimerText, { color: theme.textSecondary }]}>
              This is a computer generated Statement and may have any discrepancy by virtue of delayed data transfer or any technical glitch. You are requested to verify this SOA with your actual transactions and report us for any discrepancy immediately.
            </ThemedText>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.md,
    gap: Spacing.md,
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
  statementCard: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    overflow: "hidden",
  },
  companyHeader: {
    flexDirection: "column",
    padding: Spacing.md,
    borderBottomWidth: 1,
    alignItems: "center",
    gap: Spacing.sm,
  },
  companyLogo: {
    width: 100,
    height: 60,
  },
  companyInfo: {
    alignItems: "center",
  },
  companyName: {
    fontSize: 14,
    fontWeight: "700",
  },
  companyDetails: {
    fontSize: 11,
    marginTop: 2,
  },
  titleSection: {
    padding: Spacing.md,
    alignItems: "center",
    gap: Spacing.sm,
  },
  soaTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  folioSubtitle: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  schemeName: {
    fontSize: 12,
    textAlign: "center",
  },
  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.xs,
  },
  shareButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 13,
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  tableHeaderCell: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "600",
    textAlign: "center",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 0.5,
    borderBottomColor: "#E2E8F0",
  },
  tableCell: {
    fontSize: 9,
    textAlign: "center",
  },
  dateCol: {
    width: "18%",
  },
  typeCol: {
    width: "8%",
  },
  amtCol: {
    width: "25%",
  },
  unitsCol: {
    width: "24%",
  },
  balCol: {
    width: "25%",
  },
  noTransactions: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  noTransactionsText: {
    fontSize: 13,
  },
  summarySection: {
    flexDirection: "row",
    padding: Spacing.md,
    borderTopWidth: 1,
    alignItems: "center",
  },
  summaryItem: {
    flex: 1,
    alignItems: "center",
  },
  summaryDivider: {
    width: 1,
    height: 30,
    backgroundColor: "#CBD5E1",
  },
  summaryLabel: {
    fontSize: 10,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  disclaimerSection: {
    padding: Spacing.md,
    borderTopWidth: 1,
  },
  disclaimerTitle: {
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 4,
  },
  disclaimerText: {
    fontSize: 10,
    lineHeight: 14,
  },
});

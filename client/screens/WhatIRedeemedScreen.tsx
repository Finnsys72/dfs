import React, { useState, useLayoutEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";

interface RedemptionTransaction {
  folio: string;
  schemeName: string;
  date: string;
  type: string;
  amount: number;
  units: number;
  nav: number;
}

interface RedemptionsResponse {
  success: boolean;
  totalRedemptionAmount: number;
  totalSwitchOutAmount: number;
  totalAmount: number;
  transactionCount: number;
  redemptions: RedemptionTransaction[];
}

interface GroupedRedemptions {
  [schemeName: string]: {
    folio: string;
    transactions: RedemptionTransaction[];
    totalAmount: number;
    totalUnits: number;
  };
}

const formatCurrency = (num: number): string => {
  if (num === 0) return "0.00";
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
    formatted = absNum.toFixed(2);
  }
  return (isNegative ? "-" : "") + formatted;
};

const formatFullCurrency = (num: number): string => {
  if (num === 0) return "0.00";
  const isNegative = num < 0;
  const absNum = Math.abs(num);
  if (absNum >= 10000000) {
    return (isNegative ? "-" : "") + (absNum / 10000000).toFixed(2) + " Cr";
  } else if (absNum >= 100000) {
    return (isNegative ? "-" : "") + (absNum / 100000).toFixed(2) + " L";
  } else if (absNum >= 1000) {
    return (isNegative ? "-" : "") + (absNum / 1000).toFixed(2) + " K";
  }
  return (isNegative ? "-" : "") + absNum.toFixed(2);
};

export default function WhatIRedeemedScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const [expandedSchemes, setExpandedSchemes] = useState<Set<string>>(new Set());
  const navigation = useNavigation();

  const buildQueryParams = () => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
      params.invid = String(selectedMemberId);
    }
    return params;
  };

  const { data, isLoading, isError } = useQuery<RedemptionsResponse>({
    queryKey: ["/api/redemptions", user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) throw new Error("No credentials");
      const baseUrl = getApiUrl();
      const url = new URL("/api/redemptions", baseUrl);
      const params = buildQueryParams();
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch redemptions");
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

  // Group redemptions by scheme
  const groupedRedemptions: GroupedRedemptions = {};
  if (data?.redemptions) {
    data.redemptions.forEach((txn) => {
      const key = `${txn.schemeName}__${txn.folio}`;
      if (!groupedRedemptions[key]) {
        groupedRedemptions[key] = {
          folio: txn.folio,
          transactions: [],
          totalAmount: 0,
          totalUnits: 0,
        };
      }
      groupedRedemptions[key].transactions.push(txn);
      groupedRedemptions[key].totalAmount += txn.amount;
      groupedRedemptions[key].totalUnits += txn.units;
    });
  }

  const toggleExpand = (schemeKey: string) => {
    setExpandedSchemes((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(schemeKey)) {
        newSet.delete(schemeKey);
      } else {
        newSet.add(schemeKey);
      }
      return newSet;
    });
  };

  const generatePDF = useCallback(async () => {
    if (!data) return;
    
    try {
      const now = new Date();
      const dateStr = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;

      let tableRowsHtml = '';
      Object.entries(groupedRedemptions).forEach(([key, schemeData]) => {
        const schemeName = key.split('__')[0];
        schemeData.transactions.forEach((txn, idx) => {
          tableRowsHtml += `
            <tr>
              <td style="font-size: 11px;">${idx === 0 ? schemeName : ''}</td>
              <td style="font-size: 11px;">${idx === 0 ? schemeData.folio : ''}</td>
              <td style="font-size: 11px;">${txn.date}</td>
              <td style="font-size: 11px;">${txn.type}</td>
              <td style="text-align: right; font-size: 11px;">${txn.units.toFixed(3)}</td>
              <td style="text-align: right; font-size: 11px;">${txn.nav.toFixed(4)}</td>
              <td style="text-align: right; font-size: 11px;">₹${formatFullCurrency(txn.amount)}</td>
            </tr>
          `;
        });
      });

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
            .summary-section { background: #f8f9fa; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
            .summary-title { font-size: 14px; font-weight: bold; color: #0A4D68; margin-bottom: 10px; }
            .summary-grid { display: flex; justify-content: space-between; flex-wrap: wrap; }
            .summary-item { flex: 1; min-width: 120px; text-align: center; padding: 10px; }
            .summary-label { font-size: 10px; color: #666; margin-bottom: 3px; }
            .summary-value { font-size: 14px; font-weight: bold; color: #333; }
            .total-badge { background: #E67E22; color: white; padding: 8px 15px; border-radius: 20px; display: inline-block; margin: 10px auto; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { background: #E67E22; color: white; padding: 10px 8px; text-align: left; font-size: 11px; }
            td { padding: 8px; border-bottom: 1px solid #eee; }
            .disclaimer { margin-top: 30px; padding: 15px; background: #fff9e6; border: 1px solid #ffd54f; border-radius: 8px; font-size: 10px; color: #666; line-height: 1.5; }
            .disclaimer-title { font-weight: bold; color: #333; margin-bottom: 5px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="contact">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          
          <div class="report-title">What I Redeemed? Report</div>
          <div class="report-date">(As on date: ${dateStr})</div>
          
          <div class="summary-section">
            <div class="summary-title">Redemption Summary</div>
            <div style="text-align: center; margin-bottom: 10px;">
              <span class="total-badge">Total Redeemed: ₹${formatFullCurrency(data.totalAmount)}</span>
            </div>
            <div class="summary-grid">
              <div class="summary-item">
                <div class="summary-label">Redemptions</div>
                <div class="summary-value">₹${formatFullCurrency(data.totalRedemptionAmount)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Switch Out</div>
                <div class="summary-value">₹${formatFullCurrency(data.totalSwitchOutAmount)}</div>
              </div>
              <div class="summary-item">
                <div class="summary-label">Total Transactions</div>
                <div class="summary-value">${data.transactionCount}</div>
              </div>
            </div>
          </div>
          
          <table>
            <tr>
              <th>Scheme Name</th>
              <th>Folio</th>
              <th>Date</th>
              <th>Type</th>
              <th style="text-align: right;">Units</th>
              <th style="text-align: right;">NAV</th>
              <th style="text-align: right;">Amount</th>
            </tr>
            ${tableRowsHtml}
          </table>
          
          <div class="disclaimer">
            <div class="disclaimer-title">Disclaimer:</div>
            Mutual Fund investments are subject to market risks, read all scheme related documents carefully at: https://www.sebi.gov.in/filings/mutual-funds.html The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. The Mutual Fund is not guaranteeing or assuring any dividend under any of the schemes and the same is subject to the availability and adequacy of distributable surplus.
          </div>
        </body>
        </html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      
      if (Platform.OS === 'web') {
        const link = document.createElement('a');
        link.href = uri;
        link.download = `What_I_Redeemed_${dateStr.replace(/\//g, '-')}.pdf`;
        link.click();
      } else {
        await Sharing.shareAsync(uri, { UTI: '.pdf', mimeType: 'application/pdf' });
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
    }
  }, [data, groupedRedemptions]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={generatePDF} style={{ padding: 8, marginRight: -4 }}>
          <Feather name="download" size={22} color="#0A4D68" />
        </Pressable>
      ),
    });
  }, [navigation, generatePDF]);

  if (isLoading) {
    return (
      <View style={[styles.loadingContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading redemption data...</Text>
      </View>
    );
  }

  if (isError) {
    return (
      <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl, backgroundColor: theme.backgroundRoot }]}>
        <Text style={[styles.errorText, { color: theme.danger }]}>Unable to load data. Please try again.</Text>
      </View>
    );
  }

  const schemeEntries = Object.entries(groupedRedemptions).sort((a, b) => b[1].totalAmount - a[1].totalAmount);

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      {/* Sticky Hero Card */}
      <View style={{ paddingTop: headerHeight + Spacing.md, paddingHorizontal: Spacing.md }}>
        <LinearGradient
          colors={['#E67E22', '#D35400']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          <View style={styles.heroContent}>
            <View style={styles.heroIconContainer}>
              <Feather name="arrow-down-circle" size={28} color="#fff" />
            </View>
            <View style={styles.heroTextContainer}>
              <Text style={styles.heroLabel}>Total Amount Redeemed</Text>
              <Text style={styles.heroValue}>{formatCurrency(data?.totalAmount || 0)}</Text>
              <Text style={styles.heroSubtext}>{data?.transactionCount || 0} Transactions</Text>
            </View>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Redemptions</Text>
              <Text style={styles.heroStatValue}>{formatCurrency(data?.totalRedemptionAmount || 0)}</Text>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Switch Out</Text>
              <Text style={styles.heroStatValue}>{formatCurrency(data?.totalSwitchOutAmount || 0)}</Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        {/* Transaction List */}
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Redemption Details</Text>
          
          {schemeEntries.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
              <Feather name="inbox" size={40} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redemptions found</Text>
            </View>
          ) : (
            schemeEntries.map(([key, schemeData], index) => {
              const schemeName = key.split('__')[0];
              const isExpanded = expandedSchemes.has(key);
              
              return (
                <View
                  key={key}
                  style={[
                    styles.schemeCard,
                    { backgroundColor: theme.cardBg, borderColor: theme.border },
                  ]}
                >
                  <Pressable
                    onPress={() => toggleExpand(key)}
                    style={styles.schemeHeader}
                  >
                    <View style={styles.schemeInfo}>
                      <Text style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
                        {schemeName}
                      </Text>
                      <Text style={[styles.folioText, { color: theme.textSecondary }]}>
                        Folio: {schemeData.folio} | {schemeData.transactions.length} txns
                      </Text>
                    </View>
                    <View style={styles.schemeAmountContainer}>
                      <Text style={[styles.schemeAmount, { color: '#E67E22' }]}>
                        {formatCurrency(schemeData.totalAmount)}
                      </Text>
                      <Feather
                        name={isExpanded ? "chevron-up" : "chevron-down"}
                        size={20}
                        color={theme.textSecondary}
                      />
                    </View>
                  </Pressable>
                  
                  {isExpanded ? (
                    <View style={[styles.transactionsList, { borderTopColor: theme.border }]}>
                      {schemeData.transactions.map((txn, idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.transactionRow,
                            idx < schemeData.transactions.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                          ]}
                        >
                          <View style={styles.transactionLeft}>
                            <Text style={[styles.transactionDate, { color: theme.text }]}>{txn.date}</Text>
                            <Text style={[styles.transactionType, { color: theme.textSecondary }]}>{txn.type}</Text>
                          </View>
                          <View style={styles.transactionMiddle}>
                            <Text style={[styles.transactionUnits, { color: theme.textSecondary }]}>
                              {txn.units.toFixed(3)} units
                            </Text>
                            <Text style={[styles.transactionNav, { color: theme.textSecondary }]}>
                              NAV: {txn.nav.toFixed(4)}
                            </Text>
                          </View>
                          <Text style={[styles.transactionAmount, { color: '#E67E22' }]}>
                            {formatCurrency(txn.amount)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 14,
    textAlign: "center",
  },
  heroCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
  },
  heroContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  heroIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.2)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
  },
  heroTextContainer: {
    flex: 1,
  },
  heroLabel: {
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    marginBottom: 4,
  },
  heroValue: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
  },
  heroSubtext: {
    fontSize: 11,
    color: "rgba(255,255,255,0.7)",
    marginTop: 2,
  },
  heroStats: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.15)",
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
  },
  heroStatItem: {
    flex: 1,
    alignItems: "center",
  },
  heroStatDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  heroStatLabel: {
    fontSize: 10,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#fff",
  },
  scrollView: {
    flex: 1,
  },
  sectionContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
  },
  emptyCard: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  schemeCard: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
    overflow: "hidden",
  },
  schemeHeader: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
  },
  schemeInfo: {
    flex: 1,
  },
  schemeName: {
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  folioText: {
    fontSize: 11,
    marginTop: 2,
  },
  schemeAmountContainer: {
    alignItems: "flex-end",
    marginLeft: Spacing.sm,
  },
  schemeAmount: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 2,
  },
  transactionsList: {
    borderTopWidth: 1,
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  transactionLeft: {
    flex: 1,
  },
  transactionDate: {
    fontSize: 12,
    fontWeight: "500",
  },
  transactionType: {
    fontSize: 10,
    marginTop: 1,
  },
  transactionMiddle: {
    flex: 1,
    alignItems: "center",
  },
  transactionUnits: {
    fontSize: 11,
  },
  transactionNav: {
    fontSize: 10,
    marginTop: 1,
  },
  transactionAmount: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "right",
    minWidth: 80,
  },
});

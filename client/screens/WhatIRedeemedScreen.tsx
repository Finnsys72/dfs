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
  currentNav: number;
  currentNavDate: string;
  currentValueIfHeld: number;
  opportunityLoss: number;
  days: number;
  returnType: string;
  returnValue: number;
}

interface RedemptionsResponse {
  success: boolean;
  totalRedemptionAmount: number;
  totalSwitchOutAmount: number;
  totalAmount: number;
  totalOpportunityLoss: number;
  transactionCount: number;
  redemptions: RedemptionTransaction[];
}

interface GroupedRedemptions {
  [schemeName: string]: {
    folio: string;
    transactions: RedemptionTransaction[];
    totalAmount: number;
    totalUnits: number;
    totalOpportunityLoss: number;
    currentNav: number;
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
          totalOpportunityLoss: 0,
          currentNav: txn.currentNav,
        };
      }
      groupedRedemptions[key].transactions.push(txn);
      groupedRedemptions[key].totalAmount += txn.amount;
      groupedRedemptions[key].totalUnits += txn.units;
      groupedRedemptions[key].totalOpportunityLoss += txn.opportunityLoss;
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
          const returnColor = txn.opportunityLoss >= 0 ? '#00C896' : '#E53935';
          tableRowsHtml += `
            <tr>
              <td style="font-size: 10px;">${idx === 0 ? schemeName : ''}</td>
              <td style="font-size: 10px;">${idx === 0 ? schemeData.folio : ''}</td>
              <td style="font-size: 10px;">${txn.date}</td>
              <td style="text-align: right; font-size: 10px;">${txn.units.toFixed(3)}</td>
              <td style="text-align: right; font-size: 10px;">₹${formatFullCurrency(txn.amount)}</td>
              <td style="text-align: right; font-size: 10px;">${txn.currentNav.toFixed(4)}</td>
              <td style="text-align: right; font-size: 10px;">₹${formatFullCurrency(txn.currentValueIfHeld)}</td>
              <td style="text-align: right; font-size: 10px; color: ${returnColor};">${txn.opportunityLoss >= 0 ? '+' : ''}₹${formatFullCurrency(txn.opportunityLoss)}</td>
              <td style="text-align: right; font-size: 10px; color: ${returnColor};">${txn.returnValue >= 0 ? '+' : ''}${txn.returnValue.toFixed(2)}% (${txn.returnType})</td>
            </tr>
          `;
        });
      });

      const opportunityColor = data.totalOpportunityLoss >= 0 ? '#00C896' : '#E53935';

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
            .summary-item { flex: 1; min-width: 100px; text-align: center; padding: 10px; }
            .summary-label { font-size: 9px; color: #666; margin-bottom: 3px; }
            .summary-value { font-size: 13px; font-weight: bold; color: #333; }
            .total-badge { background: #E67E22; color: white; padding: 8px 15px; border-radius: 20px; display: inline-block; margin: 10px auto; }
            .remarks { background: #e3f2fd; padding: 12px; border-radius: 8px; margin-bottom: 15px; border-left: 4px solid #2196F3; }
            .remarks-title { font-weight: bold; color: #1976D2; margin-bottom: 8px; font-size: 12px; }
            .remarks-text { font-size: 11px; color: #333; line-height: 1.5; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th { background: #E67E22; color: white; padding: 8px 4px; text-align: left; font-size: 9px; }
            td { padding: 6px 4px; border-bottom: 1px solid #eee; }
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
              <div class="summary-item">
                <div class="summary-label">Opportunity ${data.totalOpportunityLoss >= 0 ? 'Gain' : 'Loss'}</div>
                <div class="summary-value" style="color: ${opportunityColor};">${data.totalOpportunityLoss >= 0 ? '+' : ''}₹${formatFullCurrency(data.totalOpportunityLoss)}</div>
              </div>
            </div>
          </div>

          <div class="remarks">
            <div class="remarks-title">Remarks:</div>
            <div class="remarks-text">
              <strong>Current NAV:</strong> NAV as on T-1 (yesterday)<br/>
              <strong>Current Value (if not redeemed):</strong> Current NAV x Redeemed Units<br/>
              <strong>Opportunity Loss/Gain:</strong> Current Value - Redeemed Amount<br/>
              <strong>Return:</strong> Absolute Return if holding period < 1 Year, CAGR if >= 1 Year
            </div>
          </div>
          
          <table>
            <tr>
              <th>Scheme Name</th>
              <th>Folio</th>
              <th>Date</th>
              <th style="text-align: right;">Units</th>
              <th style="text-align: right;">Redeemed Amt</th>
              <th style="text-align: right;">Current NAV</th>
              <th style="text-align: right;">Current Value</th>
              <th style="text-align: right;">Opp. Loss/Gain</th>
              <th style="text-align: right;">Return</th>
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
  const isOpportunityGain = (data?.totalOpportunityLoss || 0) >= 0;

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
            <View style={styles.heroStatDivider} />
            <View style={styles.heroStatItem}>
              <Text style={styles.heroStatLabel}>Opportunity {isOpportunityGain ? 'Gain' : 'Loss'}</Text>
              <Text style={[styles.heroStatValue, { color: isOpportunityGain ? '#A7F3D0' : '#FCA5A5' }]}>
                {isOpportunityGain ? '+' : ''}{formatCurrency(data?.totalOpportunityLoss || 0)}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        {/* Remarks Section */}
        <View style={[styles.remarksCard, { backgroundColor: '#e3f2fd', borderColor: '#2196F3' }]}>
          <Text style={styles.remarksTitle}>Remarks:</Text>
          <Text style={styles.remarksText}>
            <Text style={styles.remarksBold}>Current NAV:</Text> NAV as on T-1 (yesterday){'\n'}
            <Text style={styles.remarksBold}>Current Value (if not redeemed):</Text> NAV x Redeemed Units{'\n'}
            <Text style={styles.remarksBold}>Opportunity Loss/Gain:</Text> Current Value - Redeemed Amount{'\n'}
            <Text style={styles.remarksBold}>Return:</Text> Abs if {'<'} 1 Year, CAGR if {'>='} 1 Year
          </Text>
        </View>

        {/* Transaction List */}
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Redemption Details</Text>
          
          {schemeEntries.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.cardBg, borderColor: theme.border }]}>
              <Feather name="inbox" size={40} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redemptions found</Text>
            </View>
          ) : (
            schemeEntries.map(([key, schemeData]) => {
              const schemeName = key.split('__')[0];
              const isExpanded = expandedSchemes.has(key);
              const isSchemeGain = schemeData.totalOpportunityLoss >= 0;
              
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
                        Folio: {schemeData.folio} | {schemeData.transactions.length} txns | NAV: {schemeData.currentNav.toFixed(2)}
                      </Text>
                    </View>
                    <View style={styles.schemeAmountContainer}>
                      <Text style={[styles.schemeAmount, { color: '#E67E22' }]}>
                        {formatCurrency(schemeData.totalAmount)}
                      </Text>
                      <Text style={[styles.opportunityText, { color: isSchemeGain ? '#00C896' : '#E53935' }]}>
                        {isSchemeGain ? '+' : ''}{formatCurrency(schemeData.totalOpportunityLoss)}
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
                      {schemeData.transactions.map((txn, idx) => {
                        const isGain = txn.opportunityLoss >= 0;
                        return (
                          <View
                            key={idx}
                            style={[
                              styles.transactionRow,
                              idx < schemeData.transactions.length - 1 && { borderBottomWidth: 1, borderBottomColor: theme.border },
                            ]}
                          >
                            <View style={styles.txnHeader}>
                              <View style={styles.txnLeft}>
                                <Text style={[styles.transactionDate, { color: theme.text }]}>{txn.date}</Text>
                                <Text style={[styles.transactionType, { color: theme.textSecondary }]}>{txn.type} | {txn.days} days</Text>
                              </View>
                              <View style={styles.txnRight}>
                                <Text style={[styles.transactionAmount, { color: '#E67E22' }]}>
                                  {formatCurrency(txn.amount)}
                                </Text>
                                <Text style={[styles.txnUnits, { color: theme.textSecondary }]}>{txn.units.toFixed(3)} units</Text>
                              </View>
                            </View>
                            <View style={[styles.txnDetails, { backgroundColor: theme.backgroundRoot }]}>
                              <View style={styles.txnDetailRow}>
                                <View style={styles.txnDetailItem}>
                                  <Text style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>Current NAV</Text>
                                  <Text style={[styles.txnDetailValue, { color: theme.text }]}>{txn.currentNav.toFixed(4)}</Text>
                                </View>
                                <View style={styles.txnDetailItem}>
                                  <Text style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>Current Value</Text>
                                  <Text style={[styles.txnDetailValue, { color: theme.text }]}>{formatCurrency(txn.currentValueIfHeld)}</Text>
                                </View>
                                <View style={styles.txnDetailItem}>
                                  <Text style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>Opp. {isGain ? 'Gain' : 'Loss'}</Text>
                                  <Text style={[styles.txnDetailValue, { color: isGain ? '#00C896' : '#E53935' }]}>
                                    {isGain ? '+' : ''}{formatCurrency(txn.opportunityLoss)}
                                  </Text>
                                </View>
                                <View style={styles.txnDetailItem}>
                                  <Text style={[styles.txnDetailLabel, { color: theme.textSecondary }]}>{txn.returnType}</Text>
                                  <Text style={[styles.txnDetailValue, { color: isGain ? '#00C896' : '#E53935' }]}>
                                    {txn.returnValue >= 0 ? '+' : ''}{txn.returnValue.toFixed(2)}%
                                  </Text>
                                </View>
                              </View>
                            </View>
                          </View>
                        );
                      })}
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
    fontSize: 9,
    color: "rgba(255,255,255,0.7)",
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 12,
    fontWeight: "600",
    color: "#fff",
  },
  scrollView: {
    flex: 1,
  },
  remarksCard: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderLeftWidth: 4,
  },
  remarksTitle: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1976D2",
    marginBottom: Spacing.xs,
  },
  remarksText: {
    fontSize: 11,
    color: "#333",
    lineHeight: 18,
  },
  remarksBold: {
    fontWeight: "600",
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
    fontSize: 10,
    marginTop: 2,
  },
  schemeAmountContainer: {
    alignItems: "flex-end",
    marginLeft: Spacing.sm,
  },
  schemeAmount: {
    fontSize: 14,
    fontWeight: "600",
  },
  opportunityText: {
    fontSize: 11,
    fontWeight: "500",
    marginTop: 2,
  },
  transactionsList: {
    borderTopWidth: 1,
  },
  transactionRow: {
    padding: Spacing.md,
  },
  txnHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  txnLeft: {
    flex: 1,
  },
  txnRight: {
    alignItems: "flex-end",
  },
  transactionDate: {
    fontSize: 12,
    fontWeight: "500",
  },
  transactionType: {
    fontSize: 10,
    marginTop: 1,
  },
  transactionAmount: {
    fontSize: 13,
    fontWeight: "600",
  },
  txnUnits: {
    fontSize: 10,
    marginTop: 1,
  },
  txnDetails: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  txnDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  txnDetailItem: {
    flex: 1,
    alignItems: "center",
  },
  txnDetailLabel: {
    fontSize: 9,
    marginBottom: 2,
  },
  txnDetailValue: {
    fontSize: 11,
    fontWeight: "500",
  },
});

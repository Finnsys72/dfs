import React, { useState, useLayoutEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { useRedemptions } from "@/contexts/RedemptionsContext";

interface RedemptionTxn {
  date: string;
  units: number;
  nav: number;
  costValue: number;
  redeemedValue: number;
  days: number;
  currentDate: string;
  currentNav: number;
  currentNavDate: string;
  currentValue: number;
  cagr: number;
}

interface RedemptionScheme {
  schemeName: string;
  folio: string;
  assetType: string;
  transactions: RedemptionTxn[];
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

export default function WhatIRedeemedScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { selectedMemberName } = useFamily();
  const [expandedSchemes, setExpandedSchemes] = useState<Set<string>>(new Set());

  const { data, isLoading, isError, refresh } = useRedemptions();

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

      let schemesHtml = '';
      const pdfSchemes = (data.redemptions as RedemptionScheme[]).filter((s: RedemptionScheme) => {
        const n = s.schemeName.toUpperCase();
        return !(/\bIDCW\b/.test(n) || /\bDISTRIBUTION\b/.test(n) || /\bDIVIDEND\b/.test(n) || /\bDIV\b/.test(n));
      });
      pdfSchemes.forEach((scheme: RedemptionScheme) => {
        schemesHtml += `<div style="margin-bottom: 12px; border: 1px solid #ddd; border-radius: 6px; overflow: hidden;">`;
        schemesHtml += `<div style="background: #0A4D68; color: white; padding: 8px 10px; font-size: 11px; font-weight: bold;">${scheme.schemeName}<br/><span style="font-weight: normal; font-size: 9px;">Folio: ${scheme.folio} | ${scheme.assetType}</span></div>`;
        scheme.transactions.forEach((txn) => {
          const cagrColor = txn.cagr >= 0 ? '#00C896' : '#E53935';
          const pdfGainLoss = txn.redeemedValue - txn.costValue;
          const pdfIsGain = pdfGainLoss >= 0;
          const pdfGainColor = pdfIsGain ? '#00C896' : '#E53935';
          const pdfCostNav = txn.units > 0 ? (txn.costValue / txn.units).toFixed(4) : '0.0000';
          let pdfCagrStr = 'N/A';
          let pdfCagrColor = '#333';
          if (txn.costValue > 0 && txn.days > 0) {
            const c = (Math.pow(txn.redeemedValue / txn.costValue, 365 / txn.days) - 1) * 100;
            if (isFinite(c)) {
              pdfCagrStr = (c >= 0 ? '+' : '') + c.toFixed(2) + '%';
              pdfCagrColor = c >= 0 ? '#00C896' : '#E53935';
            }
          }
          schemesHtml += `
            <div style="padding: 8px 10px; border-bottom: 1px solid #eee;">
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                <div><span style="font-size: 8px; color: #999;">Redeemed Date</span><br/><span style="font-size: 10px;">${txn.date}</span></div>
                <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Units</span><br/><span style="font-size: 10px;">${txn.units.toFixed(3)}</span></div>
                <div style="text-align: right;"><span style="font-size: 8px; color: #999;">NAV</span><br/><span style="font-size: 10px;">${txn.nav.toFixed(4)}</span></div>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                <div><span style="font-size: 8px; color: #999;">Cost NAV</span><br/><span style="font-size: 10px;">${pdfCostNav}</span></div>
                <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Cost Value</span><br/><span style="font-size: 10px;">₹${formatCurrency(txn.costValue)}</span></div>
                <div style="text-align: right;"><span style="font-size: 8px; color: #999;">Redeemed Value</span><br/><span style="font-size: 10px; color: #E67E22;">₹${formatCurrency(txn.redeemedValue)}</span></div>
              </div>
              <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                <div><span style="font-size: 8px; color: #999;">Days</span><br/><span style="font-size: 10px;">${txn.days}</span></div>
                <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Gain/Loss</span><br/><span style="font-size: 10px; color: ${pdfGainColor}; font-weight: 600;">${pdfIsGain ? '+' : ''}₹${formatCurrency(pdfGainLoss)}</span></div>
                <div style="text-align: right;"><span style="font-size: 8px; color: #999;">CAGR%</span><br/><span style="font-size: 10px; color: ${pdfCagrColor}; font-weight: 600;">${pdfCagrStr}</span></div>
              </div>
              ${txn.currentNav > 0 ? `<div style="background: ${txn.cagr >= 0 ? '#E8F5E9' : '#FFEBEE'}; padding: 6px 8px; border-radius: 4px; margin-top: 4px;">
                <div style="font-size: 9px; font-weight: 600; color: ${txn.cagr >= 0 ? '#2E7D32' : '#C62828'}; margin-bottom: 4px;">If Not Redeemed</div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                  <div><span style="font-size: 8px; color: #999;">Assumed Invested Date</span><br/><span style="font-size: 10px;">${txn.date}</span></div>
                  <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Units</span><br/><span style="font-size: 10px;">${txn.units.toFixed(3)}</span></div>
                  <div style="text-align: right;"><span style="font-size: 8px; color: #999;">Cost NAV</span><br/><span style="font-size: 10px;">${txn.nav.toFixed(4)}</span></div>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
                  <div><span style="font-size: 8px; color: #999;">NAV (As on ${txn.currentNavDate})</span><br/><span style="font-size: 10px;">${txn.currentNav.toFixed(4)}</span></div>
                  <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Cost Value</span><br/><span style="font-size: 10px;">₹${formatCurrency(txn.redeemedValue)}</span></div>
                  <div style="text-align: right;"><span style="font-size: 8px; color: #999;">Current Value</span><br/><span style="font-size: 10px; color: ${cagrColor}; font-weight: 600;">₹${formatCurrency(txn.currentValue)}</span></div>
                </div>
                <div style="display: flex; justify-content: space-between;">
                  <div><span style="font-size: 8px; color: #999;">Days</span><br/><span style="font-size: 10px;">${txn.days}</span></div>
                  <div style="text-align: center;"><span style="font-size: 8px; color: #999;">Gain/Loss</span><br/><span style="font-size: 10px; color: ${cagrColor}; font-weight: 600;">${txn.cagr >= 0 ? '+' : ''}₹${formatCurrency(txn.currentValue - txn.redeemedValue)}</span></div>
                  <div style="text-align: right;"><span style="font-size: 8px; color: #999;">CAGR</span><br/><span style="font-size: 10px; color: ${cagrColor}; font-weight: 600;">${txn.cagr >= 0 ? '+' : ''}${txn.cagr.toFixed(2)}%</span></div>
                </div>
              </div>` : ''}
            </div>`;
        });
        schemesHtml += `</div>`;
      });

      const html = `
        <!DOCTYPE html>
        <html><head><meta charset="utf-8">
        <style>
          body { font-family: Arial, sans-serif; padding: 15px; font-size: 11px; }
          .header { text-align: center; margin-bottom: 15px; border-bottom: 2px solid #0A4D68; padding-bottom: 12px; }
          .logo { font-size: 20px; font-weight: bold; color: #0A4D68; margin-bottom: 4px; }
          .contact { font-size: 10px; color: #666; }
          .report-title { text-align: center; font-size: 16px; font-weight: bold; color: #333; margin: 15px 0 4px 0; }
          .report-date { text-align: center; font-size: 11px; color: #666; margin-bottom: 15px; }
          .disclaimer { margin-top: 20px; padding: 10px; background: #fff9e6; border: 1px solid #ffd54f; border-radius: 6px; font-size: 9px; color: #666; line-height: 1.4; }
          .disclaimer-title { font-weight: bold; color: #333; margin-bottom: 4px; }
        </style></head>
        <body>
          <div class="header">
            <div class="logo">DURGA FINANCIAL SERVICES</div>
            <div class="contact">+91 98765 43210 | info@durgafinancial.com</div>
          </div>
          <div class="report-title">What I Redeemed? Report</div>
          <div class="report-date">(As on date: ${dateStr})</div>
          ${schemesHtml}
          <div class="disclaimer">
            <div class="disclaimer-title">Disclaimer:</div>
            Mutual Fund investments are subject to market risks, read all scheme related documents carefully at: https://www.sebi.gov.in/filings/mutual-funds.html
          </div>
        </body></html>`;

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
  }, [data]);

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
        <ActivityIndicator size="large" color="#E5A525" />
        <Text style={{ color: "#E5A525", marginTop: Spacing.md, fontSize: 14 }}>Loading redemptions...</Text>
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

  const schemes: RedemptionScheme[] = (data?.redemptions || []).filter((s: RedemptionScheme) => {
    const name = s.schemeName.toUpperCase();
    return !(/\bIDCW\b/.test(name) || /\bDISTRIBUTION\b/.test(name) || /\bDIVIDEND\b/.test(name) || /\bDIV\b/.test(name));
  });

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

        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Redeemed Holdings ({schemes.length} Schemes)
          </Text>

          {schemes.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
              <Feather name="inbox" size={40} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No redeemed holdings found</Text>
            </View>
          ) : (
            schemes.map((scheme, sIdx) => {
              const key = `${scheme.schemeName}__${scheme.folio}`;
              const isExpanded = expandedSchemes.has(key);

              return (
                <View
                  key={key + sIdx}
                  style={[styles.schemeCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
                >
                  <Pressable onPress={() => toggleExpand(key)} style={styles.schemeHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.schemeName, { color: '#0A4D68' }]} numberOfLines={2}>
                        {scheme.schemeName}
                      </Text>
                      <Text style={[styles.folioText, { color: theme.textSecondary }]}>
                        Folio: {scheme.folio} | ({scheme.assetType})
                      </Text>
                      <Text style={[styles.folioText, { color: theme.textSecondary }]}>
                        {scheme.transactions.length} Redemption{scheme.transactions.length !== 1 ? 's' : ''}
                      </Text>
                    </View>
                    <Feather
                      name={isExpanded ? "chevron-up" : "chevron-down"}
                      size={20}
                      color={theme.textSecondary}
                    />
                  </Pressable>

                  {isExpanded ? (
                    <View style={[styles.txnListContainer, { borderTopColor: theme.border }]}>
                      {scheme.transactions.map((txn, tIdx) => {
                        const isGain = txn.cagr >= 0;
                        const gainLoss = txn.redeemedValue - txn.costValue;
                        const isRedeemedGain = gainLoss >= 0;
                        const redeemedCagr = (txn.costValue > 0 && txn.days > 0) ? (Math.pow(txn.redeemedValue / txn.costValue, 365 / txn.days) - 1) * 100 : null;
                        const redeemedCagrStr = redeemedCagr !== null && isFinite(redeemedCagr) ? ((redeemedCagr >= 0 ? '+' : '') + redeemedCagr.toFixed(2) + '%') : 'N/A';
                        const redeemedCagrColor = redeemedCagr !== null && isFinite(redeemedCagr) ? (redeemedCagr >= 0 ? '#00C896' : '#E53935') : theme.text;
                        const costNav = txn.units > 0 ? (txn.costValue / txn.units).toFixed(4) : '0.0000';
                        return (
                          <View key={tIdx} style={[styles.txnCard, tIdx > 0 ? { borderTopWidth: 1, borderTopColor: theme.border } : null]}>
                            <View style={styles.txnRow}>
                              <View style={styles.txnCell}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Redeemed Date</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{txn.date}</Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Units</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{txn.units.toFixed(3)}</Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>NAV</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{txn.nav.toFixed(4)}</Text>
                              </View>
                            </View>

                            <View style={styles.txnRow}>
                              <View style={styles.txnCell}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Cost NAV</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{costNav}</Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Cost Value</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{formatCurrency(txn.costValue)}</Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Redeemed Value</Text>
                                <Text style={[styles.txnValue, { color: '#E67E22', fontWeight: '600' }]}>{formatCurrency(txn.redeemedValue)}</Text>
                              </View>
                            </View>

                            <View style={styles.txnRow}>
                              <View style={styles.txnCell}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Days</Text>
                                <Text style={[styles.txnValue, { color: theme.text }]}>{txn.days}</Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                                <Text style={[styles.txnValue, { color: isRedeemedGain ? '#00C896' : '#E53935', fontWeight: '600' }]}>
                                  {isRedeemedGain ? '+' : ''}{formatCurrency(gainLoss)}
                                </Text>
                              </View>
                              <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>CAGR%</Text>
                                <Text style={[styles.txnValue, { color: redeemedCagrColor, fontWeight: '600' }]}>
                                  {redeemedCagrStr}
                                </Text>
                              </View>
                            </View>

                            {txn.currentNav > 0 ? (
                              <View style={[styles.ifNotRedeemedSection, { backgroundColor: isGain ? '#E8F5E9' : '#FFEBEE' }]}>
                                <Text style={[styles.ifNotRedeemedTitle, { color: isGain ? '#2E7D32' : '#C62828' }]}>
                                  If Not Redeemed
                                </Text>
                                <View style={styles.txnRow}>
                                  <View style={styles.txnCell}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Assumed Invested Date</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{txn.date}</Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Units</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{txn.units.toFixed(3)}</Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Cost NAV</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{txn.nav.toFixed(4)}</Text>
                                  </View>
                                </View>
                                <View style={[styles.txnRow, { marginTop: 4 }]}>
                                  <View style={styles.txnCell}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>NAV (As on {txn.currentNavDate})</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{txn.currentNav.toFixed(4)}</Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Cost Value</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{formatCurrency(txn.redeemedValue)}</Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Current Value</Text>
                                    <Text style={[styles.txnValue, { color: isGain ? '#00C896' : '#E53935', fontWeight: '600' }]}>{formatCurrency(txn.currentValue)}</Text>
                                  </View>
                                </View>
                                <View style={[styles.txnRow, { marginTop: 4 }]}>
                                  <View style={styles.txnCell}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Days</Text>
                                    <Text style={[styles.txnValue, { color: theme.text }]}>{txn.days}</Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'center' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>Gain/Loss</Text>
                                    <Text style={[styles.txnValue, { color: isGain ? '#00C896' : '#E53935', fontWeight: '600' }]}>
                                      {isGain ? '+' : ''}{formatCurrency(txn.currentValue - txn.redeemedValue)}
                                    </Text>
                                  </View>
                                  <View style={[styles.txnCell, { alignItems: 'flex-end' }]}>
                                    <Text style={[styles.txnLabel, { color: theme.textSecondary }]}>CAGR</Text>
                                    <Text style={[styles.txnValue, { color: isGain ? '#00C896' : '#E53935', fontWeight: '600' }]}>
                                      {txn.cagr >= 0 ? '+' : ''}{txn.cagr.toFixed(2)}%
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            ) : null}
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
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  errorText: {
    fontSize: 16,
    textAlign: "center",
  },
  scrollView: {
    flex: 1,
  },
  sectionContainer: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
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
    fontSize: 16,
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
  schemeName: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  folioText: {
    fontSize: 12,
    marginTop: 2,
  },
  txnListContainer: {
    borderTopWidth: 1,
  },
  txnCard: {
    padding: Spacing.sm,
  },
  txnRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  txnCell: {
    flex: 1,
  },
  txnLabel: {
    fontSize: 10,
    marginBottom: 1,
  },
  txnValue: {
    fontSize: 13,
    fontWeight: "500",
  },
  ifNotRedeemedSection: {
    marginTop: 6,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  ifNotRedeemedTitle: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
  },
});

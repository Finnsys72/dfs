import React, { useState, useLayoutEffect, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  Animated,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useP2P } from "@/contexts/P2PContext";

const PRIMARY_COLOR = "#0A4D68";
const SUCCESS_COLOR = "#00C896";
const ERROR_COLOR = "#e53935";
const PRIMARY_LIGHT = "#E8F4F8";

const formatAmount = (amount: number): string => {
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${(amount / 10000000).toFixed(4)} Cr`;
  if (abs >= 100000) return `${(amount / 100000).toFixed(4)} L`;
  return amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatDateForApi = (date: Date): string => {
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${date.getDate().toString().padStart(2, '0')}-${monthNames[date.getMonth()]}-${date.getFullYear()}`;
};

const formatDateForDisplay = (date: Date): string => {
  return `${date.getDate().toString().padStart(2, '0')}/${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getFullYear()}`;
};

export default function P2PReturnsScreen() {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  
  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  
  const [fromDate, setFromDate] = useState<Date>(oneYearAgo);
  const [toDate, setToDate] = useState<Date>(new Date());
  const [showFromPicker, setShowFromPicker] = useState(false);
  const [showToPicker, setShowToPicker] = useState(false);
  
  const { data, isLoading, isError, statusMessage, folioProgress, progressAnim, fetchP2P } = useP2P();
  
  const spinAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spin = Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 1500,
        useNativeDriver: true,
      })
    );
    spin.start();
    return () => spin.stop();
  }, [spinAnim]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: "row", marginRight: Spacing.md }}>
          {data ? (
            <Pressable onPress={handleDownloadPDF}>
              <Feather name="download" size={20} color="#fff" />
            </Pressable>
          ) : null}
        </View>
      ),
    });
  }, [navigation, data]);

  const handleGenerateReport = () => {
    const fromStr = formatDateForApi(fromDate);
    const toStr = formatDateForApi(toDate);
    fetchP2P(fromStr, toStr);
  };

  const handleDownloadPDF = async () => {
    if (!data) return;

    const maxChartValue = Math.max(
      ...data.chartData.map(d => Math.max(d.purchase, d.redemption)),
      1
    );

    const chartBarsHtml = data.chartData.map(d => {
      const purchaseHeight = (d.purchase / maxChartValue) * 100;
      const redemptionHeight = (d.redemption / maxChartValue) * 100;
      return `
        <div style="display: flex; flex-direction: column; align-items: center; flex: 1;">
          <div style="display: flex; flex-direction: row; align-items: flex-end; height: 80px; gap: 2px;">
            <div style="width: 12px; height: ${purchaseHeight}px; background: #00C896; border-radius: 2px;"></div>
            <div style="width: 12px; height: ${redemptionHeight}px; background: #e53935; border-radius: 2px;"></div>
          </div>
          <div style="font-size: 7px; color: #666; margin-top: 4px;">${d.month}</div>
        </div>
      `;
    }).join('');

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Arial, sans-serif; padding: 20px; font-size: 11px; }
    .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #0A4D68; padding-bottom: 15px; }
    .logo { font-size: 20px; font-weight: bold; color: #0A4D68; }
    .subtitle { color: #666; font-size: 10px; margin-top: 5px; }
    .report-title { font-size: 16px; font-weight: bold; margin: 15px 0; color: #0A4D68; text-align: center; }
    .period { text-align: center; color: #666; margin-bottom: 20px; }
    .chart-container { margin: 20px 0; padding: 15px; background: #f8f9fa; border-radius: 8px; }
    .chart-title { font-size: 12px; font-weight: bold; color: #0A4D68; margin-bottom: 10px; }
    .chart { display: flex; flex-direction: row; align-items: flex-end; gap: 8px; padding: 10px 0; }
    .legend { display: flex; gap: 20px; margin-top: 10px; }
    .legend-item { display: flex; align-items: center; gap: 5px; font-size: 9px; }
    .legend-dot { width: 10px; height: 10px; border-radius: 50%; }
    .summary-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .summary-table tr:nth-child(even) { background: #f8f9fa; }
    .summary-table td { padding: 12px 15px; border-bottom: 1px solid #eee; }
    .summary-table .label { font-weight: 500; color: #333; }
    .summary-table .value { text-align: right; font-weight: bold; font-size: 13px; }
    .positive { color: #00C896; }
    .negative { color: #e53935; }
    .xirr-row { background: #E8F4F8 !important; }
    .xirr-row .value { color: #0A4D68; font-size: 16px; }
    .footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 8px; color: #666; }
    .disclaimer { font-size: 7px; color: #999; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">Durga Financial Services</div>
    <div class="subtitle">AMFI Registered Mutual Fund Distributor</div>
  </div>
  
  <div class="report-title">Point to Point Returns Report</div>
  <div class="period">${data.fromDate} to ${data.toDate}</div>
  
  <div class="chart-container">
    <div class="chart-title">Monthly Transactions</div>
    <div class="chart">
      ${chartBarsHtml}
    </div>
    <div class="legend">
      <div class="legend-item">
        <div class="legend-dot" style="background: #00C896;"></div>
        <span>Purchases</span>
      </div>
      <div class="legend-item">
        <div class="legend-dot" style="background: #e53935;"></div>
        <span>Redemptions</span>
      </div>
    </div>
  </div>
  
  <table class="summary-table">
    <tr>
      <td class="label">Opening Balance</td>
      <td class="value">${'\u20B9'}${formatAmount(data.openingBalance)}</td>
    </tr>
    <tr>
      <td class="label">+ New Additions</td>
      <td class="value positive">+${'\u20B9'}${formatAmount(data.newAdditions)}</td>
    </tr>
    <tr>
      <td class="label">- Redemptions</td>
      <td class="value negative">-${'\u20B9'}${formatAmount(data.redemptions)}</td>
    </tr>
    <tr>
      <td class="label">Closing Balance</td>
      <td class="value">${'\u20B9'}${formatAmount(data.closingBalance)}</td>
    </tr>
    <tr class="xirr-row">
      <td class="label">XIRR (Annualized Return)</td>
      <td class="value">${data.xirr.toFixed(2)}%</td>
    </tr>
  </table>
  
  <div class="footer">
    <div>Generated by Durga Financial Services</div>
    <div class="disclaimer">
      Mutual Fund investments are subject to market risks. Please read all scheme related documents carefully before investing.
      SEBI Registration No: ARN-XXXXX
    </div>
  </div>
</body>
</html>`;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "P2P Returns Report" });
      }
    } catch (error) {
      console.error("PDF generation error:", error);
    }
  };

  const renderDatePicker = () => (
    <View style={styles.datePickerContainer}>
      <View style={styles.dateRow}>
        <View style={styles.dateField}>
          <Text style={styles.dateLabel}>From Date</Text>
          <Pressable 
            style={styles.dateButton}
            onPress={() => setShowFromPicker(true)}
          >
            <Feather name="calendar" size={16} color={PRIMARY_COLOR} />
            <Text style={styles.dateText}>{formatDateForDisplay(fromDate)}</Text>
          </Pressable>
        </View>
        
        <View style={styles.dateField}>
          <Text style={styles.dateLabel}>To Date</Text>
          <Pressable 
            style={styles.dateButton}
            onPress={() => setShowToPicker(true)}
          >
            <Feather name="calendar" size={16} color={PRIMARY_COLOR} />
            <Text style={styles.dateText}>{formatDateForDisplay(toDate)}</Text>
          </Pressable>
        </View>
      </View>
      
      <Pressable
        style={[styles.generateButton, isLoading && styles.generateButtonDisabled]}
        onPress={handleGenerateReport}
        disabled={isLoading}
      >
        <Feather name={isLoading ? "loader" : "bar-chart-2"} size={18} color="#fff" />
        <Text style={styles.generateButtonText}>
          {isLoading ? "Generating..." : "Generate Report"}
        </Text>
      </Pressable>

      {(showFromPicker || Platform.OS === "web") && (
        <DateTimePicker
          value={fromDate}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(event, selectedDate) => {
            setShowFromPicker(Platform.OS === "ios");
            if (selectedDate) setFromDate(selectedDate);
          }}
          maximumDate={toDate}
        />
      )}
      
      {(showToPicker || Platform.OS === "web") && (
        <DateTimePicker
          value={toDate}
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "default"}
          onChange={(event, selectedDate) => {
            setShowToPicker(Platform.OS === "ios");
            if (selectedDate) setToDate(selectedDate);
          }}
          minimumDate={fromDate}
          maximumDate={new Date()}
        />
      )}
    </View>
  );

  const renderLoading = () => {
    const spinInterpolate = spinAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ["0deg", "360deg"],
    });

    const progressWidth = progressAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ["0%", "100%"],
    });

    return (
      <View style={styles.loadingContainer}>
        <LinearGradient
          colors={["#E8F4F8", "#fff"]}
          style={styles.loadingGradient}
        >
          <Animated.View style={{ transform: [{ rotate: spinInterpolate }] }}>
            <Feather name="loader" size={48} color={PRIMARY_COLOR} />
          </Animated.View>
          
          <Text style={styles.loadingTitle}>Calculating Returns</Text>
          <Text style={styles.loadingSubtitle}>{statusMessage}</Text>

          {folioProgress.total > 0 ? (
            <View style={styles.progressSection}>
              <View style={styles.progressBarContainer}>
                <Animated.View
                  style={[styles.progressBar, { width: progressWidth as any }]}
                />
              </View>
              <Text style={styles.progressText}>
                {folioProgress.completed} / {folioProgress.total} folios
              </Text>
              {folioProgress.current ? (
                <Text style={styles.currentFolio}>
                  Processing: {folioProgress.current}
                </Text>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.bgHint}>
            You can browse other sections while this loads
          </Text>
        </LinearGradient>
      </View>
    );
  };

  const renderChart = () => {
    if (!data || data.chartData.length === 0) return null;

    const maxValue = Math.max(
      ...data.chartData.map(d => Math.max(d.purchase, d.redemption)),
      1
    );

    return (
      <View style={styles.chartContainer}>
        <Text style={styles.sectionTitle}>Monthly Transactions</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.chartWrapper}>
            {data.chartData.map((item, index) => {
              const purchaseHeight = (item.purchase / maxValue) * 100;
              const redemptionHeight = (item.redemption / maxValue) * 100;
              
              return (
                <View key={index} style={styles.chartBar}>
                  <View style={styles.barsContainer}>
                    <View
                      style={[
                        styles.bar,
                        styles.purchaseBar,
                        { height: Math.max(purchaseHeight, 2) },
                      ]}
                    />
                    <View
                      style={[
                        styles.bar,
                        styles.redemptionBar,
                        { height: Math.max(redemptionHeight, 2) },
                      ]}
                    />
                  </View>
                  <Text style={styles.chartLabel}>{item.month}</Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={styles.legendContainer}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: SUCCESS_COLOR }]} />
            <Text style={styles.legendText}>Purchases</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: ERROR_COLOR }]} />
            <Text style={styles.legendText}>Redemptions</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderSummary = () => {
    if (!data) return null;

    return (
      <View style={styles.summaryContainer}>
        <Text style={styles.sectionTitle}>Returns Summary</Text>
        <Text style={styles.periodText}>{data.fromDate} to {data.toDate}</Text>
        
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Opening Balance</Text>
            <Text style={styles.summaryValue}>{'\u20B9'}{formatAmount(data.openingBalance)}</Text>
          </View>
          
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: SUCCESS_COLOR }]}>+ New Additions</Text>
            <Text style={[styles.summaryValue, { color: SUCCESS_COLOR }]}>
              +{'\u20B9'}{formatAmount(data.newAdditions)}
            </Text>
          </View>
          
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: ERROR_COLOR }]}>- Redemptions</Text>
            <Text style={[styles.summaryValue, { color: ERROR_COLOR }]}>
              -{'\u20B9'}{formatAmount(data.redemptions)}
            </Text>
          </View>
          
          <View style={[styles.summaryRow, styles.summaryRowHighlight]}>
            <Text style={styles.summaryLabel}>Closing Balance</Text>
            <Text style={styles.summaryValue}>{'\u20B9'}{formatAmount(data.closingBalance)}</Text>
          </View>
        </View>
        
        <View style={styles.xirrCard}>
          <Text style={styles.xirrLabel}>XIRR (Annualized Return)</Text>
          <Text style={[
            styles.xirrValue,
            { color: data.xirr >= 0 ? SUCCESS_COLOR : ERROR_COLOR }
          ]}>
            {data.xirr >= 0 ? "+" : ""}{data.xirr.toFixed(2)}%
          </Text>
        </View>
        
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{data.totalFolios}</Text>
            <Text style={styles.statLabel}>Folios</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{data.totalTransactions}</Text>
            <Text style={styles.statLabel}>Transactions</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderError = () => (
    <View style={styles.errorContainer}>
      <Feather name="alert-circle" size={48} color={ERROR_COLOR} />
      <Text style={styles.errorTitle}>Failed to Generate Report</Text>
      <Text style={styles.errorMessage}>{statusMessage}</Text>
      <Pressable style={styles.retryButton} onPress={handleGenerateReport}>
        <Text style={styles.retryButtonText}>Try Again</Text>
      </Pressable>
    </View>
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.md,
        paddingBottom: insets.bottom + Spacing.xl,
      }}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      {renderDatePicker()}
      
      {isLoading ? (
        renderLoading()
      ) : isError ? (
        renderError()
      ) : data ? (
        <>
          {renderChart()}
          {renderSummary()}
        </>
      ) : (
        <View style={styles.emptyState}>
          <Feather name="bar-chart-2" size={64} color="#ddd" />
          <Text style={styles.emptyTitle}>Point to Point Returns</Text>
          <Text style={styles.emptyMessage}>
            Select a date range and generate the report to see your portfolio returns with XIRR calculation
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  datePickerContainer: {
    backgroundColor: "#fff",
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#eee",
  },
  dateRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  dateField: {
    flex: 1,
  },
  dateLabel: {
    fontSize: 12,
    color: "#666",
    marginBottom: 6,
    fontWeight: "500",
  },
  dateButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PRIMARY_LIGHT,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: PRIMARY_COLOR + "30",
  },
  dateText: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "600",
  },
  generateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: PRIMARY_COLOR,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  generateButtonDisabled: {
    backgroundColor: PRIMARY_COLOR + "80",
  },
  generateButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  loadingContainer: {
    marginHorizontal: Spacing.md,
    marginTop: Spacing.lg,
  },
  loadingGradient: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: "center",
  },
  loadingTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginTop: Spacing.md,
  },
  loadingSubtitle: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
    textAlign: "center",
  },
  progressSection: {
    width: "100%",
    marginTop: Spacing.lg,
    alignItems: "center",
  },
  progressBarContainer: {
    width: "100%",
    height: 8,
    backgroundColor: "#e0e0e0",
    borderRadius: 4,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginTop: Spacing.sm,
  },
  currentFolio: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
  },
  bgHint: {
    fontSize: 12,
    color: "#999",
    marginTop: Spacing.lg,
    fontStyle: "italic",
  },
  chartContainer: {
    backgroundColor: "#fff",
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#eee",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginBottom: Spacing.md,
  },
  chartWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    height: 120,
    paddingVertical: Spacing.sm,
  },
  chartBar: {
    alignItems: "center",
    marginHorizontal: 6,
    width: 40,
  },
  barsContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
    height: 100,
  },
  bar: {
    width: 14,
    borderRadius: 3,
  },
  purchaseBar: {
    backgroundColor: SUCCESS_COLOR,
  },
  redemptionBar: {
    backgroundColor: ERROR_COLOR,
  },
  chartLabel: {
    fontSize: 9,
    color: "#666",
    marginTop: 4,
  },
  legendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.lg,
    marginTop: Spacing.md,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 12,
    color: "#666",
  },
  summaryContainer: {
    backgroundColor: "#fff",
    marginHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: "#eee",
  },
  periodText: {
    fontSize: 13,
    color: "#666",
    marginBottom: Spacing.md,
    marginTop: -8,
  },
  summaryCard: {
    backgroundColor: "#f8f9fa",
    borderRadius: BorderRadius.md,
    overflow: "hidden",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  summaryRowHighlight: {
    backgroundColor: PRIMARY_LIGHT,
    borderBottomWidth: 0,
  },
  summaryLabel: {
    fontSize: 14,
    color: "#333",
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#333",
  },
  xirrCard: {
    backgroundColor: PRIMARY_LIGHT,
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    marginTop: Spacing.md,
    alignItems: "center",
    borderWidth: 1,
    borderColor: PRIMARY_COLOR + "30",
  },
  xirrLabel: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "500",
  },
  xirrValue: {
    fontSize: 32,
    fontWeight: "700",
    marginTop: 4,
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },
  statLabel: {
    fontSize: 12,
    color: "#666",
    marginTop: 2,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: Spacing.xl * 2,
    paddingHorizontal: Spacing.lg,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#666",
    marginTop: Spacing.md,
  },
  emptyMessage: {
    fontSize: 14,
    color: "#999",
    textAlign: "center",
    marginTop: 8,
    lineHeight: 20,
  },
  errorContainer: {
    alignItems: "center",
    paddingVertical: Spacing.xl,
    marginHorizontal: Spacing.md,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: ERROR_COLOR,
    marginTop: Spacing.md,
  },
  errorMessage: {
    fontSize: 14,
    color: "#666",
    textAlign: "center",
    marginTop: 4,
  },
  retryButton: {
    backgroundColor: PRIMARY_COLOR,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.md,
  },
  retryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
});

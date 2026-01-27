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
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useAging } from "@/contexts/AgingContext";
import { useFamily } from "@/contexts/FamilyContext";

const PRIMARY_COLOR = "#0A4D68";
const SUCCESS_COLOR = "#00C896";
const ERROR_COLOR = "#e53935";
const PRIMARY_LIGHT = "#E8F4F8";
const GOLDEN_COLOR = "#E5A525";

const formatAmount = (amount: number): string => {
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${(amount / 10000000).toFixed(2)} Cr`;
  if (abs >= 100000) return `${(amount / 100000).toFixed(2)} L`;
  if (abs >= 1000) return `${(amount / 1000).toFixed(2)} K`;
  return amount.toFixed(2);
};

const formatUnits = (units: number): string => {
  return units.toFixed(3);
};

const formatProfit = (value: number): string => {
  const prefix = value >= 0 ? "+" : "";
  return prefix + "₹" + formatAmount(value);
};

export default function UnitAgingReportScreen() {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [expandedSchemes, setExpandedSchemes] = useState<Set<string>>(new Set());
  
  const { data, isLoading, isError, statusMessage, folioProgress, progressAnim, refresh } = useAging();
  const { selectedMemberName, selectedMemberId, groupName } = useFamily();
  
  const displayName = selectedMemberId === 0 || selectedMemberId === "0" 
    ? groupName || "Group Portfolio" 
    : selectedMemberName || "";
  
  const spinAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isLoading) {
      spinAnim.setValue(0);
      const spin = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: false,
        })
      );
      spin.start();
      return () => spin.stop();
    }
  }, [isLoading, spinAnim]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => (
        <View>
          <Text style={{ fontSize: 17, fontWeight: "600", color: "#000" }}>Age-wise Transaction</Text>
          {displayName ? (
            <Text style={{ fontSize: 12, color: "#666", marginTop: 2 }}>{displayName}</Text>
          ) : null}
        </View>
      ),
      headerRight: () => (
        <View style={{ flexDirection: "row", marginRight: Spacing.md }}>
          <Pressable onPress={refresh} style={{ marginRight: Spacing.md }}>
            <Feather name="refresh-cw" size={20} color={PRIMARY_COLOR} />
          </Pressable>
          {data ? (
            <Pressable onPress={handleDownloadPDF}>
              <Feather name="download" size={20} color={PRIMARY_COLOR} />
            </Pressable>
          ) : null}
        </View>
      ),
    });
  }, [navigation, data, refresh, displayName]);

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

  const handleDownloadPDF = async () => {
    if (!data) return;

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
    .report-title { font-size: 16px; font-weight: bold; margin: 15px 0; color: #0A4D68; }
    .summary { display: flex; flex-wrap: wrap; margin-bottom: 20px; }
    .summary-item { width: 25%; padding: 10px; box-sizing: border-box; }
    .summary-label { color: #666; font-size: 9px; }
    .summary-value { font-size: 14px; font-weight: bold; }
    .summary-sub { font-size: 9px; color: #666; }
    table { width: 100%; border-collapse: collapse; margin-top: 15px; }
    th { background: #0A4D68; color: white; padding: 8px; text-align: left; font-size: 9px; }
    td { padding: 6px 8px; border-bottom: 1px solid #eee; font-size: 9px; }
    .scheme-name { font-weight: bold; }
    .folio { color: #666; font-size: 8px; }
    .positive { color: #00C896; }
    .negative { color: #e53935; }
    .footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #ddd; font-size: 8px; color: #666; }
    .disclaimer { font-size: 7px; color: #999; margin-top: 10px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">Durga Financial Services</div>
    <div class="subtitle">AMFI Registered Mutual Fund Distributor</div>
  </div>
  
  <div class="report-title">Age-wise Transaction Report - ${data.asOfDate}</div>
  
  <div class="summary">
    <div class="summary-item">
      <div class="summary-label">Total Schemes</div>
      <div class="summary-value">${data.totalSchemes}</div>
    </div>
    <div class="summary-item">
      <div class="summary-label">Units &gt;= 3 Months</div>
      <div class="summary-value">${formatUnits(data.units3M)}</div>
      <div class="summary-sub">(₹${formatAmount(data.value3M)})</div>
    </div>
    <div class="summary-item">
      <div class="summary-label">Units &gt;= 6 Months</div>
      <div class="summary-value">${formatUnits(data.units6M)}</div>
      <div class="summary-sub">(₹${formatAmount(data.value6M)})</div>
    </div>
    <div class="summary-item">
      <div class="summary-label">Units &gt;= 1 Year</div>
      <div class="summary-value">${formatUnits(data.units1Y)}</div>
      <div class="summary-sub">(₹${formatAmount(data.value1Y)})</div>
    </div>
    <div class="summary-item">
      <div class="summary-label">Units &gt;= 3 Years</div>
      <div class="summary-value">${formatUnits(data.units3Y)}</div>
      <div class="summary-sub">(₹${formatAmount(data.value3Y)})</div>
    </div>
  </div>
  
  <table>
    <thead>
      <tr>
        <th>Scheme</th>
        <th style="text-align:right">&gt;=3M Units</th>
        <th style="text-align:right">&gt;=6M Units</th>
        <th style="text-align:right">&gt;=1Y Units</th>
        <th style="text-align:right">&gt;=3Y Units</th>
      </tr>
    </thead>
    <tbody>
      ${data.schemes.map(s => `
        <tr>
          <td>
            <div class="scheme-name">${s.schemeName}</div>
            <div class="folio">Folio: ${s.folio}</div>
          </td>
          <td style="text-align:right">${formatUnits(s.units3M)}<br><span style="font-size:8px;color:#666">₹${formatAmount(s.value3M)}</span></td>
          <td style="text-align:right">${formatUnits(s.units6M)}<br><span style="font-size:8px;color:#666">₹${formatAmount(s.value6M)}</span></td>
          <td style="text-align:right">${formatUnits(s.units1Y)}<br><span style="font-size:8px;color:#666">₹${formatAmount(s.value1Y)}</span></td>
          <td style="text-align:right">${formatUnits(s.units3Y)}<br><span style="font-size:8px;color:#666">₹${formatAmount(s.value3Y)}</span></td>
        </tr>
      `).join('')}
    </tbody>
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
        await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Age-wise Transaction Report" });
      }
    } catch (error) {
      console.error("PDF error:", error);
    }
  };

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
              <Text style={styles.progressCount}>
                {folioProgress.completed} / {folioProgress.total}
              </Text>
            </View>
            <View style={styles.progressBarContainer}>
              <Animated.View style={[styles.progressBar, { width: progressWidth }]} />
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

  const renderError = () => (
    <View style={[styles.errorContainer, { paddingTop: headerHeight + Spacing.xl }]}>
      <Feather name="alert-circle" size={48} color={ERROR_COLOR} />
      <Text style={styles.errorText}>{statusMessage}</Text>
      <Pressable style={styles.retryButton} onPress={refresh}>
        <Text style={styles.retryText}>Retry</Text>
      </Pressable>
    </View>
  );

  const renderBarChart = () => {
    if (!data) return null;
    const maxValue = Math.max(data.value3M, data.value6M, data.value1Y, data.value3Y, 1);
    const buckets = [
      { label: ">=3\nMonths", value: data.value3M, profit: data.profit3M, color: "#22C55E" },
      { label: ">=6\nMonths", value: data.value6M, profit: data.profit6M, color: "#EAB308" },
      { label: ">=1 Year", value: data.value1Y, profit: data.profit1Y, color: "#3B82F6" },
      { label: ">=3 Years", value: data.value3Y, profit: data.profit3Y, color: "#A855F7" },
    ];

    return (
      <View style={styles.chartContainer}>
        <Text style={styles.chartTitle}>Redeemable Value by Age</Text>
        {buckets.map((bucket, idx) => (
          <View key={idx} style={styles.barRow}>
            <Text style={styles.barLabel}>{bucket.label}</Text>
            <View style={styles.barBackground}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${(bucket.value / maxValue) * 100}%`,
                    backgroundColor: bucket.color,
                  },
                ]}
              />
            </View>
          </View>
        ))}
        <View style={styles.chartXAxis}>
          <Text style={styles.chartXLabel}>₹0</Text>
          <Text style={styles.chartXLabel}>₹{formatAmount(maxValue / 4)}</Text>
          <Text style={styles.chartXLabel}>₹{formatAmount(maxValue / 2)}</Text>
          <Text style={styles.chartXLabel}>₹{formatAmount((maxValue * 3) / 4)}</Text>
          <Text style={styles.chartXLabel}>₹{formatAmount(maxValue)}</Text>
        </View>
      </View>
    );
  };

  const renderSchemeCard = (scheme: any, idx: number) => {
    const schemeKey = `${scheme.schemeName}_${scheme.folio}`;

    const buckets = [
      { label: ">=3M", units: scheme.units3M, value: scheme.value3M, cost: scheme.cost3M || 0, profit: scheme.profit3M, bg: "#DCFCE7", border: "#22C55E" },
      { label: ">=6M", units: scheme.units6M, value: scheme.value6M, cost: scheme.cost6M || 0, profit: scheme.profit6M, bg: "#FEF9C3", border: "#EAB308" },
      { label: ">=1Y", units: scheme.units1Y, value: scheme.value1Y, cost: scheme.cost1Y || 0, profit: scheme.profit1Y, bg: "#DBEAFE", border: "#3B82F6" },
      { label: ">=3Y", units: scheme.units3Y, value: scheme.value3Y, cost: scheme.cost3Y || 0, profit: scheme.profit3Y, bg: "#F3E8FF", border: "#A855F7" },
    ];

    return (
      <View key={idx} style={styles.schemeCard}>
        <Pressable onPress={() => toggleExpand(schemeKey)}>
          <Text style={styles.schemeName}>{scheme.schemeName}</Text>
          <Text style={styles.schemeInfo}>
            ({scheme.assetType} - {scheme.schemeTypeId || scheme.subAssetType})
          </Text>
          <Text style={styles.folioText}>Folio: {scheme.folio}</Text>
        </Pressable>
        
        <View style={styles.bucketsGrid}>
          {buckets.map((bucket, bIdx) => (
            <View key={bIdx} style={[styles.bucketCard, { backgroundColor: bucket.bg, borderColor: bucket.border }]}>
              <Text style={styles.bucketLabel}>{bucket.label}</Text>
              <Text style={styles.bucketUnits}>{formatUnits(bucket.units)}</Text>
              <Text style={styles.bucketValue}>(C=₹{formatAmount(bucket.cost)} | V=₹{formatAmount(bucket.value)})</Text>
              <Text style={[styles.bucketProfit, { color: bucket.profit >= 0 ? SUCCESS_COLOR : ERROR_COLOR }]}>
                {formatProfit(bucket.profit)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  if (isLoading) return renderProgressLoader();
  if (isError) return renderError();
  if (!data) return renderProgressLoader();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: "#F8FAFB" }]}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
    >
      <View style={styles.summaryCard}>
        <LinearGradient colors={["#0A4D68", "#0A5D78"]} style={styles.summaryGradient}>
          <Text style={styles.summaryDate}>Capital Gain Analysis on {data.asOfDate}</Text>
        </LinearGradient>
        
        <View style={styles.summaryGrid}>
          <View style={[styles.summaryItem, styles.summaryItemFull]}>
            <Text style={styles.summaryLabel}>Total Schemes</Text>
            <Text style={styles.summaryValue}>{data.totalSchemes}</Text>
          </View>
          
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>{"Held >= 3 Months"}</Text>
              <View style={styles.costValueRow}>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.cost3M)}</Text>
                  <Text style={styles.summaryDescriptor}>Cost</Text>
                </View>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.value3M)}</Text>
                  <Text style={styles.summaryDescriptor}>Value</Text>
                </View>
              </View>
              <Text style={[styles.summaryProfit, { color: data.profit3M >= 0 ? SUCCESS_COLOR : ERROR_COLOR }]}>
                {formatProfit(data.profit3M)}
              </Text>
              <Text style={styles.summaryDescriptor}>Gain</Text>
            </View>
            <View style={styles.columnDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>{"Held >= 6 Months"}</Text>
              <View style={styles.costValueRow}>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.cost6M)}</Text>
                  <Text style={styles.summaryDescriptor}>Cost</Text>
                </View>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.value6M)}</Text>
                  <Text style={styles.summaryDescriptor}>Value</Text>
                </View>
              </View>
              <Text style={[styles.summaryProfit, { color: data.profit6M >= 0 ? SUCCESS_COLOR : ERROR_COLOR }]}>
                {formatProfit(data.profit6M)}
              </Text>
              <Text style={styles.summaryDescriptor}>Gain</Text>
            </View>
          </View>
          
          <View style={styles.rowDivider} />
          
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>{"Held >= 1 Year"}</Text>
              <View style={styles.costValueRow}>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.cost1Y)}</Text>
                  <Text style={styles.summaryDescriptor}>Cost</Text>
                </View>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.value1Y)}</Text>
                  <Text style={styles.summaryDescriptor}>Value</Text>
                </View>
              </View>
              <Text style={[styles.summaryProfit, { color: data.profit1Y >= 0 ? SUCCESS_COLOR : ERROR_COLOR }]}>
                {formatProfit(data.profit1Y)}
              </Text>
              <Text style={styles.summaryDescriptor}>Gain</Text>
            </View>
            <View style={styles.columnDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>{"Held >= 3 Years"}</Text>
              <View style={styles.costValueRow}>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.cost3Y)}</Text>
                  <Text style={styles.summaryDescriptor}>Cost</Text>
                </View>
                <View style={styles.costValueItem}>
                  <Text style={styles.summarySub}>₹{formatAmount(data.value3Y)}</Text>
                  <Text style={styles.summaryDescriptor}>Value</Text>
                </View>
              </View>
              <Text style={[styles.summaryProfit, { color: data.profit3Y >= 0 ? SUCCESS_COLOR : ERROR_COLOR }]}>
                {formatProfit(data.profit3Y)}
              </Text>
              <Text style={styles.summaryDescriptor}>Gain</Text>
            </View>
          </View>
        </View>
      </View>

      {renderBarChart()}

      <View style={styles.schemesSection}>
        <Text style={styles.sectionTitle}>Scheme-wise Aging</Text>
        {data.schemes.map((scheme, idx) => renderSchemeCard(scheme, idx))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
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
    borderColor: PRIMARY_COLOR,
    borderTopColor: "transparent",
  },
  loadingText: {
    marginTop: Spacing.lg,
    fontSize: 16,
    fontWeight: "500",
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
    color: PRIMARY_COLOR,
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
    backgroundColor: SUCCESS_COLOR,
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
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
    backgroundColor: "#F8FAFB",
  },
  errorText: {
    marginTop: Spacing.md,
    fontSize: 16,
    color: "#666",
  },
  retryButton: {
    marginTop: Spacing.lg,
    backgroundColor: PRIMARY_COLOR,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryText: {
    color: "#fff",
    fontWeight: "600",
  },
  summaryCard: {
    margin: Spacing.md,
    backgroundColor: "#fff",
    borderRadius: BorderRadius.lg,
    overflow: "hidden",
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
      android: { elevation: 3 },
    }),
  },
  summaryGradient: {
    padding: Spacing.md,
  },
  summaryDate: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
  },
  summaryGrid: {
    flexDirection: "column",
    padding: Spacing.md,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  summaryItem: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  summaryItemFull: {
    width: "100%",
    paddingHorizontal: Spacing.sm,
  },
  columnDivider: {
    width: 1,
    backgroundColor: "#E5E5E5",
    alignSelf: "stretch",
    marginVertical: Spacing.xs,
  },
  rowDivider: {
    height: 1,
    backgroundColor: "#E5E5E5",
    marginHorizontal: Spacing.sm,
    marginVertical: Spacing.sm,
  },
  summaryLabel: {
    fontSize: 14,
    color: "#666",
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#1a1a1a",
  },
  summarySub: {
    fontSize: 14,
    color: "#666",
    marginTop: 2,
  },
  summaryProfit: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  summaryDescriptor: {
    fontSize: 9,
    color: "#999",
    marginTop: -1,
    marginBottom: 4,
  },
  costValueRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    marginTop: 4,
  },
  costValueItem: {
    alignItems: "flex-start",
  },
  chartContainer: {
    margin: Spacing.md,
    backgroundColor: "#fff",
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
      android: { elevation: 3 },
    }),
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.md,
    color: "#1a1a1a",
  },
  barRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  barLabel: {
    width: 60,
    fontSize: 11,
    color: "#666",
  },
  barBackground: {
    flex: 1,
    height: 20,
    backgroundColor: "#f0f0f0",
    borderRadius: 4,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 4,
  },
  chartXAxis: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: Spacing.sm,
    paddingLeft: 60,
  },
  chartXLabel: {
    fontSize: 9,
    color: "#999",
  },
  schemesSection: {
    padding: Spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: Spacing.md,
    color: "#1a1a1a",
  },
  schemeCard: {
    backgroundColor: "#fff",
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4 },
      android: { elevation: 2 },
    }),
  },
  schemeName: {
    fontSize: 15,
    fontWeight: "600",
    color: "#1a1a1a",
  },
  schemeInfo: {
    fontSize: 12,
    color: PRIMARY_COLOR,
    marginTop: 2,
  },
  folioText: {
    fontSize: 12,
    color: "#666",
    marginTop: 4,
    marginBottom: Spacing.sm,
  },
  bucketsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  bucketCard: {
    width: "48%",
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: "center",
  },
  bucketLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#333",
    marginBottom: 4,
  },
  bucketUnits: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1a1a1a",
  },
  bucketValue: {
    fontSize: 11,
    color: "#666",
  },
  bucketProfit: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 4,
  },
});

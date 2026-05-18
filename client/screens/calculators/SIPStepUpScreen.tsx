import React, { useMemo, useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useHeaderHeight } from "@react-navigation/elements";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import CalcSliderCard from "@/components/CalcSliderCard";
import CalcResultCard from "@/components/CalcResultCard";
import { fmtRs, fmtINRShort } from "@/lib/calcFormatters";

export default function SIPStepUpScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [monthlyInvestment, setMonthlyInvestment] = useState(25000);
  const [months, setMonths] = useState(120);
  const [expectedReturn, setExpectedReturn] = useState(12.5);
  const [annualStepUp, setAnnualStepUp] = useState(0);

  const calc = useMemo(() => {
    const monthlyRate = expectedReturn / 100 / 12;
    const years = Math.ceil(months / 12);

    const futureValueWithout =
      monthlyInvestment *
      ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) *
      (1 + monthlyRate);
    const totalInvestedWithout = monthlyInvestment * months;

    let totalInvestedWith = 0;
    let futureValueWith = 0;
    let currentSIP = monthlyInvestment;
    let monthsProcessed = 0;
    for (let year = 1; year <= years && monthsProcessed < months; year++) {
      const monthsThisYear = Math.min(12, months - monthsProcessed);
      for (let m = 1; m <= monthsThisYear; m++) {
        futureValueWith +=
          currentSIP * Math.pow(1 + monthlyRate, months - monthsProcessed);
        totalInvestedWith += currentSIP;
        monthsProcessed++;
      }
      if (year < years) currentSIP = currentSIP * (1 + annualStepUp / 100);
    }

    return {
      totalInvestedWithout: Math.round(totalInvestedWithout),
      totalGrowthWithout: Math.round(futureValueWithout - totalInvestedWithout),
      futureValueWithout: Math.round(futureValueWithout),
      totalInvestedWith: Math.round(totalInvestedWith),
      totalGrowthWith: Math.round(futureValueWith - totalInvestedWith),
      futureValueWith: Math.round(futureValueWith),
    };
  }, [monthlyInvestment, months, expectedReturn, annualStepUp]);

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: headerHeight + Spacing.lg,
            paddingBottom: tabBarHeight + Spacing.xl,
          },
        ]}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
      >
        <CalcSliderCard
          label="Monthly SIP Amount"
          display={fmtINRShort(monthlyInvestment)}
          value={monthlyInvestment}
          min={500}
          max={1000000}
          step={500}
          onChange={(v) => setMonthlyInvestment(Math.round(v / 500) * 500)}
          minLabel="₹500"
          maxLabel="₹10L"
        />
        <CalcSliderCard
          label="Investment Period (Months)"
          display={`${months} months (${(months / 12).toFixed(1)} yrs)`}
          value={months}
          min={12}
          max={480}
          step={1}
          onChange={(v) => setMonths(Math.round(v))}
          minLabel="12"
          maxLabel="480"
        />
        <CalcSliderCard
          label="Expected Annual Return"
          display={`${expectedReturn.toFixed(1)}%`}
          value={expectedReturn}
          min={5}
          max={20}
          step={0.5}
          onChange={(v) => setExpectedReturn(Math.round(v * 2) / 2)}
          minLabel="5%"
          maxLabel="20%"
        />
        <CalcSliderCard
          label="Annual Step-Up (%)"
          display={`${annualStepUp}%`}
          value={annualStepUp}
          min={0}
          max={50}
          step={1}
          onChange={(v) => setAnnualStepUp(Math.round(v))}
          minLabel="0%"
          maxLabel="50%"
        />

        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.cardBackground, borderColor: theme.border },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            {annualStepUp > 0
              ? `Future Value (with ${annualStepUp}% Step-Up)`
              : "Total Future Value"}
          </ThemedText>
          <ThemedText style={[styles.heroValue, { color: theme.primary }]}>
            {fmtRs(annualStepUp > 0 ? calc.futureValueWith : calc.futureValueWithout)}
          </ThemedText>
        </View>

        {annualStepUp > 0 ? (
          <>
            <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              Without Step-Up
            </ThemedText>
            <CalcResultCard
              rows={[
                { label: "Total Invested", value: fmtRs(calc.totalInvestedWithout) },
                { label: "Total Growth", value: fmtRs(calc.totalGrowthWithout), color: theme.success },
                { label: "Future Value", value: fmtRs(calc.futureValueWithout), highlight: true },
              ]}
            />
            <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              With {annualStepUp}% Annual Step-Up
            </ThemedText>
            <CalcResultCard
              rows={[
                { label: "Total Invested", value: fmtRs(calc.totalInvestedWith) },
                { label: "Total Growth", value: fmtRs(calc.totalGrowthWith), color: theme.success },
                { label: "Future Value", value: fmtRs(calc.futureValueWith), highlight: true },
              ]}
            />
          </>
        ) : (
          <CalcResultCard
            rows={[
              { label: "Total Invested", value: fmtRs(calc.totalInvestedWithout) },
              { label: "Total Growth", value: fmtRs(calc.totalGrowthWithout), color: theme.success },
              { label: "Future Value", value: fmtRs(calc.futureValueWithout), highlight: true },
            ]}
          />
        )}

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          Mutual Fund investments are subject to market risks. This is an
          illustration only.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16 },
  heroCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 4,
    marginBottom: 8,
  },
  heroLabel: { fontSize: 13, marginBottom: 4 },
  heroValue: { fontSize: 22, fontWeight: "800" },
  sectionTitle: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 12,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  note: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
    fontStyle: "italic",
  },
});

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

export default function RetirementPlanningScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [retirementAmount, setRetirementAmount] = useState(20000000);
  const [currentAge, setCurrentAge] = useState(25);
  const [retirementAge, setRetirementAge] = useState(60);
  const [inflationRate, setInflationRate] = useState(7.5);
  const [expectedReturn, setExpectedReturn] = useState(12.5);
  const [currentSavings, setCurrentSavings] = useState(100000);

  const calc = useMemo(() => {
    const yearsToSave = Math.max(0, retirementAge - currentAge);
    const months = yearsToSave * 12;
    const inflationAdjustedAmount =
      retirementAmount * Math.pow(1 + inflationRate / 100, yearsToSave);
    const savingsGrowth =
      currentSavings * Math.pow(1 + expectedReturn / 100, yearsToSave);
    const finalTarget = Math.max(0, inflationAdjustedAmount - savingsGrowth);
    const monthlyRate = expectedReturn / 100 / 12;
    let monthlySIP = 0;
    if (months > 0 && monthlyRate > 0) {
      monthlySIP =
        (finalTarget * monthlyRate) /
        ((Math.pow(1 + monthlyRate, months) - 1) * (1 + monthlyRate));
    }
    const totalInvested = monthlySIP * months;
    const totalGrowth = Math.max(0, finalTarget - totalInvested);
    return {
      inflationAdjustedAmount,
      savingsGrowth,
      finalTarget,
      yearsToSave,
      monthlySIP,
      totalInvested,
      totalGrowth,
    };
  }, [retirementAmount, currentAge, retirementAge, inflationRate, expectedReturn, currentSavings]);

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
          label="Retirement Corpus Needed (Today's Value)"
          display={fmtINRShort(retirementAmount)}
          value={retirementAmount}
          min={5000000}
          max={1000000000}
          step={500000}
          onChange={setRetirementAmount}
          minLabel="₹50L"
          maxLabel="₹100Cr"
        />
        <CalcSliderCard
          label="Current Age"
          display={`${currentAge} yrs`}
          value={currentAge}
          min={18}
          max={70}
          step={1}
          onChange={(v) => {
            const c = Math.round(v);
            setCurrentAge(c);
            if (retirementAge <= c) setRetirementAge(Math.min(c + 1, 85));
          }}
          minLabel="18"
          maxLabel="70"
        />
        <CalcSliderCard
          label="Retirement Age"
          display={`${retirementAge} yrs`}
          value={retirementAge}
          min={currentAge + 1}
          max={85}
          step={1}
          onChange={(v) => setRetirementAge(Math.round(v))}
          minLabel={`${currentAge + 1}`}
          maxLabel="85"
        />
        <CalcSliderCard
          label="Expected Inflation Rate"
          display={`${inflationRate.toFixed(1)}%`}
          value={inflationRate}
          min={3}
          max={15}
          step={0.5}
          onChange={(v) => setInflationRate(Math.round(v * 2) / 2)}
          minLabel="3%"
          maxLabel="15%"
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
          label="Current Savings"
          display={fmtINRShort(currentSavings)}
          value={currentSavings}
          min={0}
          max={100000000}
          step={50000}
          onChange={setCurrentSavings}
          minLabel="₹0"
          maxLabel="₹10Cr"
        />

        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.cardBackground, borderColor: theme.border },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            Monthly Savings Required
          </ThemedText>
          <ThemedText style={[styles.heroValue, { color: theme.primary }]}>
            {fmtRs(calc.monthlySIP)}
          </ThemedText>
          <ThemedText style={[styles.heroSub, { color: theme.textTertiary }]}>
            for {calc.yearsToSave} years
          </ThemedText>
        </View>

        <CalcResultCard
          rows={[
            {
              label: "Inflation-Adjusted Retirement Corpus",
              sub: `${retirementAmount.toLocaleString("en-IN")} today → after ${calc.yearsToSave} yrs`,
              value: fmtRs(calc.inflationAdjustedAmount),
            },
            {
              label: "Future Value of Current Savings",
              sub: `at ${expectedReturn}% p.a.`,
              value: fmtRs(calc.savingsGrowth),
              color: theme.success,
            },
            {
              label: "Final Target via SIP",
              sub: "(minus growth of savings)",
              value: fmtRs(calc.finalTarget),
            },
            {
              label: `Total Invested over ${calc.yearsToSave} yrs`,
              value: fmtRs(calc.totalInvested),
            },
            {
              label: "Total Growth from SIP",
              value: fmtRs(calc.totalGrowth),
              color: theme.success,
              highlight: true,
            },
          ]}
        />

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          This is for illustration purposes only. Actual returns may vary.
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
  },
  heroLabel: { fontSize: 13, marginBottom: 4 },
  heroValue: { fontSize: 24, fontWeight: "800" },
  heroSub: { fontSize: 11, marginTop: 2 },
  note: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
    fontStyle: "italic",
  },
});

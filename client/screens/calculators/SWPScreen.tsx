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

export default function SWPScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [investmentAmount, setInvestmentAmount] = useState(10000000);
  const [withdrawalPerLakh, setWithdrawalPerLakh] = useState(750);
  const [expectedReturn, setExpectedReturn] = useState(12);
  const [swpPeriod, setSwpPeriod] = useState(5);

  const calc = useMemo(() => {
    const investmentInLakhs = investmentAmount / 100000;
    const monthlyWithdrawal = withdrawalPerLakh * investmentInLakhs;
    const monthlyRate = expectedReturn / 100 / 12;
    const totalMonths = swpPeriod * 12;
    let balance = investmentAmount;
    let totalWithdrawn = 0;
    let monthsLasted = 0;
    for (let month = 1; month <= totalMonths; month++) {
      balance = balance + balance * monthlyRate - monthlyWithdrawal;
      totalWithdrawn += monthlyWithdrawal;
      if (balance <= 0) {
        balance = 0;
        monthsLasted = month;
        break;
      }
      monthsLasted = month;
    }
    const finalBalance = Math.max(0, balance);
    const totalGrowth = finalBalance + totalWithdrawn - investmentAmount;
    return {
      monthlyWithdrawal,
      totalWithdrawn,
      finalBalance,
      totalGrowth,
      monthsLasted,
      yearsLasted: Math.floor(monthsLasted / 12),
      remainingMonths: monthsLasted % 12,
      corpusExhausted: balance <= 0,
    };
  }, [investmentAmount, withdrawalPerLakh, expectedReturn, swpPeriod]);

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
          label="Total Investment Amount"
          display={fmtINRShort(investmentAmount)}
          value={investmentAmount}
          min={100000}
          max={100000000}
          step={100000}
          onChange={setInvestmentAmount}
          minLabel="₹1L"
          maxLabel="₹10Cr"
        />
        <CalcSliderCard
          label="Withdrawal Rate (₹ per Lakh per month)"
          display={`₹${withdrawalPerLakh}`}
          value={withdrawalPerLakh}
          min={100}
          max={2000}
          step={50}
          onChange={(v) => setWithdrawalPerLakh(Math.round(v))}
          minLabel="₹100"
          maxLabel="₹2000"
        />
        <CalcSliderCard
          label="Expected Annual Return"
          display={`${expectedReturn.toFixed(1)}%`}
          value={expectedReturn}
          min={1}
          max={30}
          step={0.5}
          onChange={(v) => setExpectedReturn(Math.round(v * 2) / 2)}
          minLabel="1%"
          maxLabel="30%"
        />
        <CalcSliderCard
          label="SWP Period (Years)"
          display={`${swpPeriod} Years`}
          value={swpPeriod}
          min={1}
          max={30}
          step={1}
          onChange={(v) => setSwpPeriod(Math.round(v))}
          minLabel="1 Yr"
          maxLabel="30 Yrs"
        />

        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.cardBackground, borderColor: theme.border },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            Monthly Withdrawal Amount
          </ThemedText>
          <ThemedText style={[styles.heroValue, { color: theme.primary }]}>
            {fmtRs(calc.monthlyWithdrawal)}
          </ThemedText>
        </View>

        <CalcResultCard
          rows={[
            {
              label: "Final Corpus Balance",
              value: fmtRs(calc.finalBalance),
              color: theme.success,
            },
            {
              label: `Total Withdrawn over ${swpPeriod} years`,
              value: fmtRs(calc.totalWithdrawn),
            },
            {
              label: "Total Growth Earned",
              value: fmtRs(calc.totalGrowth),
              color: calc.totalGrowth >= 0 ? theme.success : theme.danger,
              highlight: true,
            },
          ]}
        />

        {calc.corpusExhausted ? (
          <View
            style={[
              styles.warningCard,
              {
                backgroundColor: `${theme.danger}15`,
                borderColor: theme.danger,
              },
            ]}
          >
            <ThemedText
              style={[styles.warningText, { color: theme.danger }]}
            >
              Warning: Corpus will exhaust after {calc.yearsLasted} years{" "}
              {calc.remainingMonths} months at this withdrawal rate.
            </ThemedText>
          </View>
        ) : null}

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          This is an illustration only. Actual returns may vary based on market
          conditions.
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
  warningCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  warningText: { fontSize: 13, fontWeight: "600", textAlign: "center" },
  note: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
    fontStyle: "italic",
  },
});

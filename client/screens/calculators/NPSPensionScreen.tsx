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

export default function NPSPensionScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [currentAge, setCurrentAge] = useState(30);
  const [retirementAge, setRetirementAge] = useState(60);
  const [monthlyContribution, setMonthlyContribution] = useState(5000);
  const [stepUpPct, setStepUpPct] = useState(5);
  const [returnPct, setReturnPct] = useState(10);

  const calc = useMemo(() => {
    const years = Math.max(1, retirementAge - currentAge);
    const monthlyRate = returnPct / 100 / 12;
    const annualStepUp = stepUpPct / 100;

    let corpus = 0;
    let totalInvested = 0;
    let monthly = monthlyContribution;
    for (let y = 1; y <= years; y++) {
      for (let m = 1; m <= 12; m++) {
        corpus = corpus * (1 + monthlyRate) + monthly;
        totalInvested += monthly;
      }
      monthly = monthly * (1 + annualStepUp);
    }

    const totalCorpus = corpus;
    const lumpsum = totalCorpus * 0.6;
    const annuityCorpus = totalCorpus * 0.4;
    const annuityRate = 0.06 / 12;
    const monthlyPension = annuityCorpus * annuityRate;

    return {
      totalCorpus: Math.round(totalCorpus),
      totalInvested: Math.round(totalInvested),
      growth: Math.round(totalCorpus - totalInvested),
      lumpsum: Math.round(lumpsum),
      monthlyPension: Math.round(monthlyPension),
      years,
    };
  }, [currentAge, retirementAge, monthlyContribution, stepUpPct, returnPct]);

  const investedPct =
    calc.totalCorpus > 0 ? (calc.totalInvested / calc.totalCorpus) * 100 : 0;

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
          label="Current Age"
          display={`${currentAge} yrs`}
          value={currentAge}
          min={18}
          max={70}
          step={1}
          onChange={(v) => {
            const c = Math.round(v);
            setCurrentAge(c);
            if (retirementAge <= c) setRetirementAge(Math.min(c + 1, 75));
          }}
          minLabel="18"
          maxLabel="70"
        />
        <CalcSliderCard
          label="Retirement Age"
          display={`${retirementAge} yrs`}
          value={retirementAge}
          min={currentAge + 1}
          max={75}
          step={1}
          onChange={(v) => setRetirementAge(Math.round(v))}
          minLabel={`${currentAge + 1}`}
          maxLabel="75"
        />
        <CalcSliderCard
          label="Monthly NPS Contribution"
          display={fmtINRShort(monthlyContribution)}
          value={monthlyContribution}
          min={500}
          max={100000}
          step={500}
          onChange={(v) => setMonthlyContribution(Math.round(v / 500) * 500)}
          minLabel="₹500"
          maxLabel="₹1L"
        />
        <CalcSliderCard
          label="Annual Step-Up in Contribution"
          display={`${stepUpPct}%`}
          value={stepUpPct}
          min={0}
          max={25}
          step={1}
          onChange={(v) => setStepUpPct(Math.round(v))}
          minLabel="0%"
          maxLabel="25%"
        />
        <CalcSliderCard
          label="Expected Annual Return"
          display={`${returnPct.toFixed(1)}%`}
          value={returnPct}
          min={6}
          max={15}
          step={0.5}
          onChange={(v) => setReturnPct(Math.round(v * 2) / 2)}
          minLabel="6%"
          maxLabel="15%"
        />

        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.cardBackground, borderColor: theme.border },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            Projected NPS Corpus at {retirementAge}
          </ThemedText>
          <ThemedText style={[styles.heroValue, { color: theme.primary }]}>
            {fmtINRShort(calc.totalCorpus)}
          </ThemedText>
          <ThemedText style={[styles.heroSub, { color: theme.textTertiary }]}>
            after {calc.years} years of investing
          </ThemedText>

          <View style={styles.payoutRow}>
            <View
              style={[
                styles.payoutBox,
                { backgroundColor: `${theme.primaryLight}15` },
              ]}
            >
              <ThemedText
                style={[styles.payoutLabel, { color: theme.primaryLight }]}
              >
                Lump-sum Payout
              </ThemedText>
              <ThemedText style={styles.payoutValue}>
                {fmtINRShort(calc.lumpsum)}
              </ThemedText>
              <ThemedText
                style={[styles.payoutSub, { color: theme.textTertiary }]}
              >
                60% of corpus
              </ThemedText>
            </View>
            <View
              style={[
                styles.payoutBox,
                { backgroundColor: `${theme.success}15` },
              ]}
            >
              <ThemedText
                style={[styles.payoutLabel, { color: theme.success }]}
              >
                Monthly Pension
              </ThemedText>
              <ThemedText style={styles.payoutValue}>
                {fmtINRShort(calc.monthlyPension)}
              </ThemedText>
              <ThemedText
                style={[styles.payoutSub, { color: theme.textTertiary }]}
              >
                40% annuity @ 6%
              </ThemedText>
            </View>
          </View>

          <View style={[styles.barTrack, { backgroundColor: `${theme.success}30` }]}>
            <View
              style={[
                styles.barFill,
                { width: `${investedPct}%`, backgroundColor: theme.primaryLight },
              ]}
            />
          </View>
          <View style={styles.barLabels}>
            <ThemedText style={[styles.barLabel, { color: theme.textTertiary }]}>
              Invested ({investedPct.toFixed(0)}%)
            </ThemedText>
            <ThemedText style={[styles.barLabel, { color: theme.textTertiary }]}>
              Growth ({(100 - investedPct).toFixed(0)}%)
            </ThemedText>
          </View>
        </View>

        <CalcResultCard
          rows={[
            { label: "Total Amount Invested", value: fmtRs(calc.totalInvested) },
            {
              label: "Total Growth",
              value: fmtRs(calc.growth),
              color: theme.success,
            },
            {
              label: "Projected NPS Corpus",
              value: fmtRs(calc.totalCorpus),
              highlight: true,
            },
          ]}
        />

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          NPS illustration only. Annuity rate assumed at 6% p.a. Actual returns
          may vary.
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
  heroValue: { fontSize: 26, fontWeight: "800" },
  heroSub: { fontSize: 11, marginTop: 2 },
  payoutRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    width: "100%",
  },
  payoutBox: {
    flex: 1,
    borderRadius: 12,
    padding: 10,
    alignItems: "center",
  },
  payoutLabel: { fontSize: 11, fontWeight: "600", marginBottom: 4 },
  payoutValue: { fontSize: 14, fontWeight: "700" },
  payoutSub: { fontSize: 10, marginTop: 2 },
  barTrack: {
    width: "100%",
    height: 8,
    borderRadius: 4,
    marginTop: 14,
    overflow: "hidden",
  },
  barFill: { height: "100%" },
  barLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    width: "100%",
  },
  barLabel: { fontSize: 10 },
  note: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
    fontStyle: "italic",
  },
});

import React, { useMemo, useState } from "react";
import { View, StyleSheet, Pressable, ScrollView } from "react-native";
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

type Mode = "crorepati" | "custom";

export default function BecomeCrorepatiScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [mode, setMode] = useState<Mode>("crorepati");

  const [targetWealth, setTargetWealth] = useState(10000000);
  const [currentAge, setCurrentAge] = useState(25);
  const [targetAge, setTargetAge] = useState(40);
  const [currentSavings, setCurrentSavings] = useState(0);

  const [targetAmount, setTargetAmount] = useState(10000000);
  const [timePeriod, setTimePeriod] = useState(10);

  const [expectedReturn, setExpectedReturn] = useState(12.5);

  const calc = useMemo(() => {
    const monthlyReturn = expectedReturn / 100 / 12;
    if (mode === "crorepati") {
      const years = Math.max(0, targetAge - currentAge);
      if (years <= 0)
        return {
          finalTarget: 0,
          savingsGrowth: 0,
          yearsToSave: 0,
          monthlySIP: 0,
          totalInvested: 0,
          totalGrowth: 0,
        };
      const savingsGrowth =
        currentSavings * Math.pow(1 + expectedReturn / 100, years);
      const finalTarget = Math.max(0, targetWealth - savingsGrowth);
      const totalMonths = years * 12;
      let monthlySIP = 0;
      if (finalTarget > 0 && monthlyReturn > 0) {
        const fvFactor =
          (Math.pow(1 + monthlyReturn, totalMonths) - 1) / monthlyReturn;
        monthlySIP = finalTarget / (fvFactor * (1 + monthlyReturn));
      }
      const totalInvested = monthlySIP * totalMonths;
      const totalGrowth = Math.max(0, finalTarget - totalInvested);
      return {
        finalTarget,
        savingsGrowth,
        yearsToSave: years,
        monthlySIP,
        totalInvested,
        totalGrowth,
      };
    } else {
      const months = timePeriod * 12;
      const monthlySIP =
        monthlyReturn > 0
          ? (targetAmount * monthlyReturn) /
            ((Math.pow(1 + monthlyReturn, months) - 1) * (1 + monthlyReturn))
          : targetAmount / months;
      const totalInvested = monthlySIP * months;
      const totalGrowth = Math.max(0, targetAmount - totalInvested);
      return {
        finalTarget: targetAmount,
        savingsGrowth: 0,
        yearsToSave: timePeriod,
        monthlySIP,
        totalInvested,
        totalGrowth,
      };
    }
  }, [
    mode,
    targetWealth,
    currentAge,
    targetAge,
    currentSavings,
    targetAmount,
    timePeriod,
    expectedReturn,
  ]);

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
        <View
          style={[
            styles.tabBar,
            { backgroundColor: theme.inputBackground, borderColor: theme.border },
          ]}
        >
          {[
            { id: "crorepati" as Mode, label: "Crorepati Plan" },
            { id: "custom" as Mode, label: "Target Amount" },
          ].map((t) => {
            const active = mode === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => setMode(t.id)}
                style={[
                  styles.tabBtn,
                  active && {
                    backgroundColor: theme.primary,
                    shadowColor: theme.primary,
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: 0.25,
                    shadowRadius: 4,
                    elevation: 3,
                  },
                ]}
              >
                <ThemedText
                  style={{
                    fontSize: 13,
                    color: active ? "#FFFFFF" : theme.textSecondary,
                    fontWeight: active ? "700" : "500",
                  }}
                >
                  {t.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        {mode === "crorepati" ? (
          <>
            <CalcSliderCard
              label="Target Wealth"
              display={fmtINRShort(targetWealth)}
              value={targetWealth}
              min={1000000}
              max={500000000}
              step={500000}
              onChange={setTargetWealth}
              minLabel="₹10L"
              maxLabel="₹50Cr"
            />
            <CalcSliderCard
              label="Current Age"
              display={`${currentAge} yrs`}
              value={currentAge}
              min={15}
              max={70}
              step={1}
              onChange={(v) => {
                const c = Math.round(v);
                setCurrentAge(c);
                if (targetAge <= c) setTargetAge(Math.min(c + 1, 80));
              }}
              minLabel="15"
              maxLabel="70"
            />
            <CalcSliderCard
              label="Target Age"
              display={`${targetAge} yrs`}
              value={targetAge}
              min={currentAge + 1}
              max={80}
              step={1}
              onChange={(v) => setTargetAge(Math.round(v))}
              minLabel={`${currentAge + 1}`}
              maxLabel="80"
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
          </>
        ) : (
          <>
            <CalcSliderCard
              label="Target Amount"
              display={fmtINRShort(targetAmount)}
              value={targetAmount}
              min={100000}
              max={500000000}
              step={100000}
              onChange={setTargetAmount}
              minLabel="₹1L"
              maxLabel="₹50Cr"
            />
            <CalcSliderCard
              label="Time Period (Years)"
              display={`${timePeriod} Years`}
              value={timePeriod}
              min={1}
              max={40}
              step={1}
              onChange={(v) => setTimePeriod(Math.round(v))}
              minLabel="1"
              maxLabel="40"
            />
          </>
        )}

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

        <View
          style={[
            styles.heroCard,
            { backgroundColor: theme.cardBackground, borderColor: theme.border },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            Required Monthly SIP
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
            ...(mode === "crorepati" && currentSavings > 0
              ? [
                  {
                    label: "Future Value of Current Savings",
                    value: fmtRs(calc.savingsGrowth),
                    color: theme.success,
                  },
                ]
              : []),
            {
              label: "Total Amount Invested via SIP",
              value: fmtRs(calc.totalInvested),
            },
            {
              label: "Total Growth from SIP",
              value: fmtRs(calc.totalGrowth),
              color: theme.success,
            },
            {
              label: mode === "crorepati" ? "Target Wealth" : "Target Amount",
              value: fmtRs(mode === "crorepati" ? targetWealth : targetAmount),
              highlight: true,
            },
          ]}
        />

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          This is for illustration purposes only. Mutual Fund investments are
          subject to market risks.
        </ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingHorizontal: 16 },
  tabBar: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: "center",
  },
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

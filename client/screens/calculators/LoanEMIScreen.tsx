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

type LoanType = "home" | "personal" | "car" | "education";

const loanDefaults: Record<
  LoanType,
  { amount: number; rate: number; tenure: number; maxAmount: number }
> = {
  home: { amount: 5000000, rate: 8.5, tenure: 20, maxAmount: 100000000 },
  personal: { amount: 2500000, rate: 12.5, tenure: 5, maxAmount: 10000000 },
  car: { amount: 1000000, rate: 9.5, tenure: 7, maxAmount: 10000000 },
  education: { amount: 1500000, rate: 10.5, tenure: 10, maxAmount: 50000000 },
};

const loanTabs: { id: LoanType; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "personal", label: "Personal" },
  { id: "car", label: "Car" },
  { id: "education", label: "Education" },
];

export default function LoanEMIScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const [loanType, setLoanType] = useState<LoanType>("home");
  const [loanAmount, setLoanAmount] = useState(loanDefaults.home.amount);
  const [interestRate, setInterestRate] = useState(loanDefaults.home.rate);
  const [tenureYears, setTenureYears] = useState(loanDefaults.home.tenure);

  const handleLoanTypeChange = (type: LoanType) => {
    setLoanType(type);
    setLoanAmount(loanDefaults[type].amount);
    setInterestRate(loanDefaults[type].rate);
    setTenureYears(loanDefaults[type].tenure);
  };

  const calc = useMemo(() => {
    const months = tenureYears * 12;
    const monthlyRate = interestRate / 100 / 12;
    if (monthlyRate === 0) {
      return {
        emi: loanAmount / months,
        totalInterest: 0,
        totalPayment: loanAmount,
      };
    }
    const emi =
      (loanAmount *
        monthlyRate *
        Math.pow(1 + monthlyRate, months)) /
      (Math.pow(1 + monthlyRate, months) - 1);
    const totalPayment = emi * months;
    return {
      emi,
      totalInterest: totalPayment - loanAmount,
      totalPayment,
    };
  }, [loanAmount, interestRate, tenureYears]);

  const principalPct = (loanAmount / calc.totalPayment) * 100;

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
          {loanTabs.map((t) => {
            const active = loanType === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => handleLoanTypeChange(t.id)}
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
                  style={[
                    styles.tabText,
                    {
                      color: active ? "#FFFFFF" : theme.textSecondary,
                      fontWeight: active ? "700" : "500",
                    },
                  ]}
                >
                  {t.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <CalcSliderCard
          label={`${loanTabs.find((t) => t.id === loanType)?.label} Loan Amount`}
          display={fmtINRShort(loanAmount)}
          value={loanAmount}
          min={100000}
          max={loanDefaults[loanType].maxAmount}
          step={100000}
          onChange={setLoanAmount}
          minLabel="₹1L"
          maxLabel={fmtINRShort(loanDefaults[loanType].maxAmount)}
        />

        <CalcSliderCard
          label="Interest Rate (% per annum)"
          display={`${interestRate.toFixed(1)}%`}
          value={interestRate}
          min={5}
          max={20}
          step={0.1}
          onChange={(v) => setInterestRate(Math.round(v * 10) / 10)}
          minLabel="5%"
          maxLabel="20%"
        />

        <CalcSliderCard
          label="Loan Tenure (Years)"
          display={`${tenureYears} Years`}
          value={tenureYears}
          min={1}
          max={30}
          step={1}
          onChange={(v) => setTenureYears(Math.round(v))}
          minLabel="1 Yr"
          maxLabel="30 Yrs"
        />

        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: theme.cardBackground,
              borderColor: theme.border,
            },
          ]}
        >
          <ThemedText style={[styles.heroLabel, { color: theme.textSecondary }]}>
            Monthly EMI
          </ThemedText>
          <ThemedText style={[styles.heroValue, { color: theme.primary }]}>
            {fmtRs(calc.emi)}
          </ThemedText>
        </View>

        <CalcResultCard
          rows={[
            {
              label: `Principal Amount (${principalPct.toFixed(1)}%)`,
              value: fmtRs(loanAmount),
            },
            {
              label: `Interest Amount (${(100 - principalPct).toFixed(1)}%)`,
              value: fmtRs(calc.totalInterest),
              color: theme.danger,
            },
            {
              label: "Total Payment (Principal + Interest)",
              value: fmtRs(calc.totalPayment),
              highlight: true,
            },
          ]}
        />

        <ThemedText style={[styles.note, { color: theme.textTertiary }]}>
          This is an estimate. Actual EMI may vary based on lender terms,
          processing fees, and other charges.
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
  tabText: { fontSize: 12 },
  heroCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    alignItems: "center",
    marginTop: 4,
  },
  heroLabel: { fontSize: 13, marginBottom: 4 },
  heroValue: { fontSize: 24, fontWeight: "800" },
  note: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 16,
    paddingHorizontal: 12,
    fontStyle: "italic",
  },
});

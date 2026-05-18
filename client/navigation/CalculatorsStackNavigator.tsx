import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import CalculatorsScreen from "@/screens/CalculatorsScreen";
import CalculatorPlaceholderScreen from "@/screens/CalculatorPlaceholderScreen";
import BecomeCrorepatiScreen from "@/screens/calculators/BecomeCrorepatiScreen";
import SIPStepUpScreen from "@/screens/calculators/SIPStepUpScreen";
import SWPScreen from "@/screens/calculators/SWPScreen";
import RetirementPlanningScreen from "@/screens/calculators/RetirementPlanningScreen";
import LoanEMIScreen from "@/screens/calculators/LoanEMIScreen";
import NPSPensionScreen from "@/screens/calculators/NPSPensionScreen";

export type CalculatorsStackParamList = {
  CalculatorsMenu: undefined;
  CalculatorPlaceholder: { id: string; label: string };
  BecomeCrorepati: undefined;
  SIPStepUp: undefined;
  SWP: undefined;
  RetirementPlanning: undefined;
  LoanEMI: undefined;
  NPSPension: undefined;
};

const Stack = createNativeStackNavigator<CalculatorsStackParamList>();

const HeaderTitle = ({ icon, text }: { icon: any; text: string }) => (
  <View style={styles.headerTitleRow}>
    <Feather name={icon} size={18} color="#0A4D68" />
    <Text style={styles.headerTitleText} numberOfLines={1}>
      {text}
    </Text>
  </View>
);

export default function CalculatorsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="CalculatorsMenu"
        component={CalculatorsScreen}
        options={{
          headerTitle: () => (
            <HeaderTitle icon="percent" text="Financial Illustrations" />
          ),
        }}
      />
      <Stack.Screen
        name="BecomeCrorepati"
        component={BecomeCrorepatiScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="trending-up" text="Crorepati Plan" />,
        }}
      />
      <Stack.Screen
        name="SIPStepUp"
        component={SIPStepUpScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="trending-up" text="SIP Illustration" />,
        }}
      />
      <Stack.Screen
        name="SWP"
        component={SWPScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="arrow-down-circle" text="SWP Calculator" />,
        }}
      />
      <Stack.Screen
        name="RetirementPlanning"
        component={RetirementPlanningScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="briefcase" text="Retirement Planning" />,
        }}
      />
      <Stack.Screen
        name="LoanEMI"
        component={LoanEMIScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="credit-card" text="Loan EMI Calculator" />,
        }}
      />
      <Stack.Screen
        name="NPSPension"
        component={NPSPensionScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="shield" text="NPS Pension Calculator" />,
        }}
      />
      <Stack.Screen
        name="CalculatorPlaceholder"
        component={CalculatorPlaceholderScreen}
        options={({ route }) => ({
          headerTitle: () => (
            <HeaderTitle icon="tool" text={(route.params as any)?.label ?? "Calculator"} />
          ),
        })}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitleText: { fontSize: 17, fontWeight: "600", color: "#000", maxWidth: 240 },
});

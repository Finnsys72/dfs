import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import ReportsMenuScreen from "@/screens/ReportsMenuScreen";
import AssetwisePerformanceScreen from "@/screens/AssetwisePerformanceScreen";
import PointToPointReturnsScreen from "@/screens/PointToPointReturnsScreen";
import WhatIRedeemedScreen from "@/screens/WhatIRedeemedScreen";
import UnitAgingReportScreen from "@/screens/UnitAgingReportScreen";
import FYLedgersScreen from "@/screens/FYLedgersScreen";
import CapitalGainTaxScreen from "@/screens/CapitalGainTaxScreen";
import SchemeDetailsScreen from "@/screens/SchemeDetailsScreen";
import SOADetailsScreen from "@/screens/SOADetailsScreen";
import PortfolioXRayScreen from "@/screens/PortfolioXRayScreen";
import SIPDetailsScreen from "@/screens/SIPDetailsScreen";
import SWPLedgerScreen from "@/screens/SWPLedgerScreen";
import GoalMappedSchemesScreen from "@/screens/GoalMappedSchemesScreen";
import GoalTrackerScreen from "@/screens/GoalTrackerScreen";

export type ReportsStackParamList = {
  ReportsMenu: undefined;
  SIPReport: { initialTab: 'SIP' };
  STPReport: { initialTab: 'STP' };
  SWPLedger: undefined;
  AssetwisePerformance: undefined;
  PointToPointReturns: undefined;
  WhatIRedeemed: undefined;
  UnitAgingReport: undefined;
  FYLedgers: undefined;
  CapitalGainTaxReports: undefined;
  PortfolioXRay: undefined;
  SchemeDetails: { schmId: string };
  SOADetails: { folio: string; schemeName?: string; costValue?: string; currentValue?: string };
  GoalMappedSchemes: { gid: string; goalName?: string };
  GoalTracker: undefined;
};

const Stack = createNativeStackNavigator<ReportsStackParamList>();

export default function ReportsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="ReportsMenu"
        component={ReportsMenuScreen}
        options={({ navigation }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="file-text" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Reports</Text>
            </View>
          ),
          headerLeft: () => (
            <Pressable
              onPress={() => navigation.getParent()?.navigate("DashboardTab")}
              style={styles.backButton}
            >
              <Feather name="chevron-left" size={24} color="#0A4D68" />
            </Pressable>
          ),
        })}
      />
      <Stack.Screen
        name="SIPReport"
        component={SIPDetailsScreen}
        options={{
          headerTitle: "SIP Report",
          headerBackVisible: true,
        }}
        initialParams={{ initialTab: 'SIP' }}
      />
      <Stack.Screen
        name="STPReport"
        component={SIPDetailsScreen}
        options={{
          headerTitle: "STP Report",
          headerBackVisible: true,
        }}
        initialParams={{ initialTab: 'STP' }}
      />
      <Stack.Screen
        name="SWPLedger"
        component={SWPLedgerScreen}
        options={{
          headerTitle: "SWP Ledger",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="AssetwisePerformance"
        component={AssetwisePerformanceScreen}
        options={{
          headerTitle: "Assetwise Performance",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="PointToPointReturns"
        component={PointToPointReturnsScreen}
        options={{
          headerTitle: "Point to Point Returns",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="WhatIRedeemed"
        component={WhatIRedeemedScreen}
        options={{
          headerTitle: "What I Redeemed?",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="UnitAgingReport"
        component={UnitAgingReportScreen}
        options={{
          headerTitle: "Aging Report",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="FYLedgers"
        component={FYLedgersScreen}
        options={{
          headerTitle: "FY Ledgers",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="CapitalGainTaxReports"
        component={CapitalGainTaxScreen}
        options={{
          headerTitle: "Capital Gain Tax Reports",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="PortfolioXRay"
        component={PortfolioXRayScreen}
        options={{
          headerTitle: "Portfolio X-Ray",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="SchemeDetails"
        component={SchemeDetailsScreen}
        options={{
          headerTitle: "Scheme Details",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="SOADetails"
        component={SOADetailsScreen}
        options={{
          headerTitle: "Statement of Account",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="GoalMappedSchemes"
        component={GoalMappedSchemesScreen}
        options={{
          headerTitle: "Schemes Mapped to Goals",
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="GoalTracker"
        component={GoalTrackerScreen}
        options={{
          headerTitle: "Goal Tracker",
          headerBackVisible: true,
          headerTransparent: false,
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitleText: {
    fontSize: 17,
    fontWeight: "600",
    color: "#000",
  },
  backButton: {
    padding: 4,
    marginLeft: -4,
  },
  downloadButton: {
    padding: 8,
    marginRight: -4,
  },
});

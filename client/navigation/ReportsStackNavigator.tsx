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
  const opaqueScreenOptions = useScreenOptions({ transparent: false });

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
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="repeat" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>SIP Report</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
        initialParams={{ initialTab: 'SIP' }}
      />
      <Stack.Screen
        name="STPReport"
        component={SIPDetailsScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="shuffle" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>STP Report</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
        initialParams={{ initialTab: 'STP' }}
      />
      <Stack.Screen
        name="SWPLedger"
        component={SWPLedgerScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="corner-up-right" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>SWP Ledger</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="AssetwisePerformance"
        component={AssetwisePerformanceScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="pie-chart" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Assetwise Performance</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="PointToPointReturns"
        component={PointToPointReturnsScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="trending-up" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Point to Point Returns</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="WhatIRedeemed"
        component={WhatIRedeemedScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="download" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>What I Redeemed?</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="UnitAgingReport"
        component={UnitAgingReportScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="clock" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Aging Report</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="FYLedgers"
        component={FYLedgersScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="book" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>FY Ledgers</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="CapitalGainTaxReports"
        component={CapitalGainTaxScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="percent" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Capital Gain Tax Reports</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="PortfolioXRay"
        component={PortfolioXRayScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="activity" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Portfolio X-Ray</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="SchemeDetails"
        component={SchemeDetailsScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="info" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Scheme Details</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="SOADetails"
        component={SOADetailsScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="file-text" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Statement of Account</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="GoalMappedSchemes"
        component={GoalMappedSchemesScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="target" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Schemes Mapped to Goals</Text>
            </View>
          ),
          headerBackVisible: true,
        }}
      />
      <Stack.Screen
        name="GoalTracker"
        component={GoalTrackerScreen}
        options={{
          ...opaqueScreenOptions,
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="crosshair" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Goal Tracker</Text>
            </View>
          ),
          headerBackVisible: true,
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

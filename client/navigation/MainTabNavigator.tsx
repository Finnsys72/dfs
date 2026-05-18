import React from "react";
import { Platform } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/useTheme";
import { useFamily } from "@/contexts/FamilyContext";

import DashboardStackNavigator from "@/navigation/DashboardStackNavigator";
import TargetsStackNavigator from "@/navigation/TargetsStackNavigator";
import ScreenerStackNavigator from "@/navigation/ScreenerStackNavigator";
import MoneyMysteriesStackNavigator from "@/navigation/MoneyMysteriesStackNavigator";
import ReportsStackNavigator from "@/navigation/ReportsStackNavigator";
import AccountsStackNavigator from "@/navigation/AccountsStackNavigator";
import CalculatorsStackNavigator from "@/navigation/CalculatorsStackNavigator";

export type MainTabParamList = {
  DashboardTab: undefined;
  TargetsTab: undefined;
  ScreenerTab: undefined;
  MoneyMysteriesTab: undefined;
  ReportsTab: undefined;
  CalculatorsTab: undefined;
  AccountsTab: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export default function MainTabNavigator() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { selectedMemberId } = useFamily();
  const isConsolidated = selectedMemberId === 0 || selectedMemberId === "0";
  const bottomPadding = Platform.OS === 'ios' ? Math.max(insets.bottom, 8) : 8;

  return (
    <Tab.Navigator
      initialRouteName="DashboardTab"
      screenOptions={{
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: "rgba(255, 255, 255, 0.6)",
        tabBarStyle: {
          backgroundColor: theme.primary,
          borderTopWidth: 0,
          elevation: 12,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.15,
          shadowRadius: 8,
          paddingBottom: bottomPadding,
          height: 56 + bottomPadding,
        },
        tabBarHideOnKeyboard: true,
        headerShown: false,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
        },
      }}
    >
      <Tab.Screen
        name="DashboardTab"
        component={DashboardStackNavigator}
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <Feather name="home" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="TargetsTab"
        component={TargetsStackNavigator}
        options={{
          title: "Targets",
          tabBarIcon: ({ color, size }) => (
            <Feather name="target" size={size} color={color} />
          ),
        }}
        listeners={{
          tabPress: (e) => {
            if (isConsolidated) {
              e.preventDefault();
            }
          },
        }}
      />
      <Tab.Screen
        name="ScreenerTab"
        component={ScreenerStackNavigator}
        options={{
          title: "Funds",
          tabBarIcon: ({ color, size }) => (
            <Feather name="search" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="MoneyMysteriesTab"
        component={MoneyMysteriesStackNavigator}
        options={{
          title: "Learn",
          tabBarIcon: ({ color, size }) => (
            <Feather name="book-open" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="ReportsTab"
        component={ReportsStackNavigator}
        options={{
          title: "Reports",
          tabBarIcon: ({ color, size }) => (
            <Feather name="file-text" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="CalculatorsTab"
        component={CalculatorsStackNavigator}
        options={{
          title: "Calc",
          tabBarIcon: ({ color, size }) => (
            <Feather name="percent" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="AccountsTab"
        component={AccountsStackNavigator}
        options={{
          title: "Account",
          tabBarIcon: ({ color, size }) => (
            <Feather name="user" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useTheme } from "@/hooks/useTheme";

import DashboardStackNavigator from "@/navigation/DashboardStackNavigator";
import TargetsStackNavigator from "@/navigation/TargetsStackNavigator";
import ScreenerStackNavigator from "@/navigation/ScreenerStackNavigator";
import PortfolioXRayStackNavigator from "@/navigation/PortfolioXRayStackNavigator";
import ReportsStackNavigator from "@/navigation/ReportsStackNavigator";
import AccountsStackNavigator from "@/navigation/AccountsStackNavigator";

export type MainTabParamList = {
  DashboardTab: undefined;
  TargetsTab: undefined;
  ScreenerTab: undefined;
  PortfolioXRayTab: undefined;
  ReportsTab: undefined;
  AccountsTab: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export default function MainTabNavigator() {
  const { theme } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="DashboardTab"
      screenOptions={{
        tabBarActiveTintColor: theme.tabIconSelected,
        tabBarInactiveTintColor: theme.tabIconDefault,
        tabBarStyle: {
          position: "absolute",
          backgroundColor: theme.backgroundSecondary,
          borderTopWidth: 1,
          borderTopColor: theme.border,
          elevation: 8,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.05,
          shadowRadius: 4,
        },
                headerShown: false,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "500",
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
      />
      <Tab.Screen
        name="ScreenerTab"
        component={ScreenerStackNavigator}
        options={{
          title: "Screener",
          tabBarIcon: ({ color, size }) => (
            <Feather name="search" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="PortfolioXRayTab"
        component={PortfolioXRayStackNavigator}
        options={{
          title: "X-Ray",
          tabBarIcon: ({ color, size }) => (
            <Feather name="pie-chart" size={size} color={color} />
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

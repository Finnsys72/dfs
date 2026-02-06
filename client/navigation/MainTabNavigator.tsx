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
        tabBarActiveTintColor: "#00C896",
        tabBarInactiveTintColor: "rgba(255, 255, 255, 0.6)",
        tabBarStyle: {
          position: "absolute",
          backgroundColor: "#0A4D68",
          borderTopWidth: 0,
          elevation: 12,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.15,
          shadowRadius: 8,
        },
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

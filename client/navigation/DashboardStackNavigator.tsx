import React from "react";
import { View, Pressable, StyleSheet, Image, Text } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useTheme } from "@/hooks/useTheme";
import DashboardScreen from "@/screens/DashboardScreen";
import FolioDetailsScreen from "@/screens/FolioDetailsScreen";
import SIPDetailsScreen from "@/screens/SIPDetailsScreen";
import InvestmentLedgerScreen from "@/screens/InvestmentLedgerScreen";
import InvestedNetBreakdownScreen from "@/screens/InvestedNetBreakdownScreen";
import SOADetailsScreen from "@/screens/SOADetailsScreen";
import YourRMScreen from "@/screens/YourRMScreen";
import CartScreen from "@/screens/CartScreen";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

export type DashboardStackParamList = {
  Dashboard: undefined;
  FolioDetails: undefined;
  SIPDetails: undefined;
  InvestmentLedger: undefined;
  InvestedNetBreakdown: undefined;
  SOADetails: { folio: string; schemeName?: string; costValue?: string; currentValue?: string };
  YourRM: undefined;
  Cart: undefined;
};

const Stack = createNativeStackNavigator<DashboardStackParamList>();

function HeaderLogo() {
  return (
    <Image
      source={require("../../assets/images/company-logo.png")}
      style={styles.logo}
      resizeMode="contain"
    />
  );
}

function HeaderIcons() {
  const { theme } = useTheme();
  const navigation = useNavigation<any>();

  return (
    <View style={styles.headerIcons}>
      <Pressable 
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => {}}
      >
        <Feather name="search" size={22} color={theme.primary} />
      </Pressable>
      <Pressable 
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => {}}
      >
        <Feather name="bell" size={22} color={theme.primary} />
      </Pressable>
      <Pressable 
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => navigation.navigate('Cart')}
      >
        <Feather name="shopping-cart" size={22} color={theme.primary} />
      </Pressable>
      <Pressable 
        style={({ pressed }) => [styles.rmButton, { opacity: pressed ? 0.7 : 1, borderColor: theme.primary }]}
        onPress={() => navigation.navigate('YourRM')}
      >
        <Text style={[styles.rmText, { color: theme.primary }]}>RM</Text>
      </Pressable>
    </View>
  );
}

export default function DashboardStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });
  const { theme } = useTheme();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          headerTitle: "",
          headerLeft: () => <HeaderLogo />,
          headerRight: () => <HeaderIcons />,
          headerStyle: {
            backgroundColor: theme.backgroundRoot,
          },
          headerShadowVisible: false,
        }}
      />
      <Stack.Screen
        name="FolioDetails"
        component={FolioDetailsScreen}
        options={{
          headerTitle: "Folio Details",
        }}
      />
      <Stack.Screen
        name="SIPDetails"
        component={SIPDetailsScreen}
        options={{
          headerTitle: "SIP Details",
        }}
      />
      <Stack.Screen
        name="InvestmentLedger"
        component={InvestmentLedgerScreen}
        options={{
          headerTitle: "Investment Ledger",
        }}
      />
      <Stack.Screen
        name="InvestedNetBreakdown"
        component={InvestedNetBreakdownScreen}
        options={{
          headerTitle: "Invested (Net) Breakdown",
        }}
      />
      <Stack.Screen
        name="SOADetails"
        component={SOADetailsScreen}
        options={{
          headerTitle: "Statement of Account",
        }}
      />
      <Stack.Screen
        name="YourRM"
        component={YourRMScreen}
        options={{
          headerTitle: "Your RM",
        }}
      />
      <Stack.Screen
        name="Cart"
        component={CartScreen}
        options={{
          headerTitle: "My Cart",
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  logo: {
    width: 120,
    height: 36,
    marginLeft: Spacing.sm,
  },
  headerIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginRight: Spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    justifyContent: "center",
    alignItems: "center",
  },
  rmButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.xs,
    borderWidth: 1.5,
    justifyContent: "center",
    alignItems: "center",
  },
  rmText: {
    fontSize: 12,
    fontWeight: "700",
  },
});

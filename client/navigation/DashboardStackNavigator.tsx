import React from "react";
import { View, Pressable, StyleSheet, Image, Text } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";
import DashboardScreen from "@/screens/DashboardScreen";
import FolioDetailsScreen from "@/screens/FolioDetailsScreen";
import SIPDetailsScreen from "@/screens/SIPDetailsScreen";
import InvestmentLedgerScreen from "@/screens/InvestmentLedgerScreen";
import InvestedNetBreakdownScreen from "@/screens/InvestedNetBreakdownScreen";
import SOADetailsScreen from "@/screens/SOADetailsScreen";
import YourRMScreen from "@/screens/YourRMScreen";
import CartScreen from "@/screens/CartScreen";
import NotificationsScreen from "@/screens/NotificationsScreen";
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
  Notifications: undefined;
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
  const { user } = useAuth();
  const { selectedMemberId } = useFamily();

  // Determine invid for cart count
  const getInvid = (): string => {
    if (selectedMemberId === null) {
      return user?.invid?.toString() || "";
    }
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      return ""; // Consolidated view - no cart
    }
    return selectedMemberId.toString();
  };

  const invid = getInvid();
  const isConsolidatedView = selectedMemberId === 0 || selectedMemberId === "0";

  // Fetch cart count
  const { data: cartData } = useQuery<{ success: boolean; items: any[] }>({
    queryKey: ["/api/cart", user?.usr, invid],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd || !invid) return { success: true, items: [] };
      const url = new URL("/api/cart", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      url.searchParams.set("invid", invid);
      const response = await fetch(url.toString());
      if (!response.ok) return { success: true, items: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd && !!invid && !isConsolidatedView,
    staleTime: 30 * 1000, // 30 seconds
  });

  // Fetch notifications for unread count
  const { data: notifData } = useQuery<{ success: boolean; notifications: any[] }>({
    queryKey: ["/api/notifications", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return { success: true, notifications: [] };
      const url = new URL("/api/notifications", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) return { success: true, notifications: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 60 * 1000, // 1 minute
  });

  const cartCount = cartData?.items?.length || 0;
  const unreadNotifCount = (notifData?.notifications || [])
    .slice(0, 3)
    .filter((n: any) => n.isread === 0 || n.isread === "0").length;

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
        onPress={() => navigation.navigate('Notifications')}
      >
        <Feather name="bell" size={22} color={theme.primary} />
        {unreadNotifCount > 0 ? (
          <View style={[styles.cartBadge, { backgroundColor: theme.danger }]}>
            <Text style={styles.cartBadgeText}>{unreadNotifCount}</Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable 
        style={({ pressed }) => [styles.iconButton, { opacity: pressed ? 0.7 : 1 }]}
        onPress={() => navigation.navigate('Cart')}
      >
        <Feather name="shopping-cart" size={22} color={theme.primary} />
        {cartCount > 0 ? (
          <View style={[styles.cartBadge, { backgroundColor: theme.danger }]}>
            <Text style={styles.cartBadgeText}>{cartCount > 99 ? "99+" : cartCount}</Text>
          </View>
        ) : null}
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
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          headerTitle: "Notifications",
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
  cartBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  cartBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
});

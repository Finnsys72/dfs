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
import SWPDetailsScreen from "@/screens/SWPDetailsScreen";
import SOADetailsScreen from "@/screens/SOADetailsScreen";
import YourRMScreen from "@/screens/YourRMScreen";
import CartScreen from "@/screens/CartScreen";
import NotificationsScreen from "@/screens/NotificationsScreen";
import AssetXIRRScreen from "@/screens/AssetXIRRScreen";
import SchemeDetailsScreen from "@/screens/SchemeDetailsScreen";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

export type DashboardStackParamList = {
  Dashboard: undefined;
  FolioDetails: undefined;
  SIPDetails: undefined;
  SWPDetails: undefined;
  InvestmentLedger: undefined;
  InvestedNetBreakdown: undefined;
  AssetXIRR: undefined;
  SchemeDetails: { schmId: string; schemeName?: string };
  SOADetails: { folio: string; schemeName?: string; costValue?: string; currentValue?: string };
  YourRM: undefined;
  Cart: undefined;
  Notifications: undefined;
};

const Stack = createNativeStackNavigator<DashboardStackParamList>();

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
        style={({ pressed }) => [styles.rmButton, { opacity: pressed ? 0.7 : 1, backgroundColor: theme.primary }]}
        onPress={() => navigation.navigate('YourRM')}
      >
        <Text style={[styles.rmText, { color: '#FFFFFF' }]}>RM</Text>
      </Pressable>
    </View>
  );
}

function getYesterdayDate(): string {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const day = yesterday.getDate().toString().padStart(2, '0');
  const month = (yesterday.getMonth() + 1).toString().padStart(2, '0');
  const year = yesterday.getFullYear();
  return `${day}/${month}/${year}`;
}

function HeaderLeft() {
  const { theme } = useTheme();
  return (
    <View style={styles.headerLeft}>
      <Text style={[styles.asOnText, { color: theme.textSecondary }]}>
        As on: {getYesterdayDate()}
      </Text>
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
          headerLeft: () => <HeaderLeft />,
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
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="folder" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Folio Details</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="SIPDetails"
        component={SIPDetailsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="refresh-cw" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>SIP Details</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="SWPDetails"
        component={SWPDetailsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="repeat" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>SWP Details</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="InvestmentLedger"
        component={InvestmentLedgerScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="book" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Investment Ledger</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="InvestedNetBreakdown"
        component={InvestedNetBreakdownScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="layers" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Invested (Net) Breakdown</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="AssetXIRR"
        component={AssetXIRRScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="trending-up" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Asset-wise XIRR</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="SchemeDetails"
        component={SchemeDetailsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="info" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Scheme Details</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="SOADetails"
        component={SOADetailsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="file" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Statement of Account</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="YourRM"
        component={YourRMScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="headphones" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Your RM</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="Cart"
        component={CartScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="shopping-cart" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>My Cart</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="bell" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Notifications</Text>
            </View>
          ),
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
    width: 32,
    height: 32,
    borderRadius: 16,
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
  headerLeft: {
    marginLeft: Spacing.sm,
  },
  asOnText: {
    fontSize: 12,
    fontWeight: "500",
  },
});

import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl } from "@/lib/query-client";
import ScreenerScreen from "@/screens/ScreenerScreen";
import CartScreen from "@/screens/CartScreen";
import YourRMScreen from "@/screens/YourRMScreen";
import SchemeDetailsScreen from "@/screens/SchemeDetailsScreen";

export type ScreenerStackParamList = {
  Screener: undefined;
  SchemeDetails: { schmId: string };
  Cart: undefined;
  YourRM: undefined;
};

const Stack = createNativeStackNavigator<ScreenerStackParamList>();

function HeaderIcons() {
  const { theme } = useTheme();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { selectedMemberId } = useFamily();

  const getInvid = (): string => {
    if (selectedMemberId === null) {
      return user?.invid?.toString() || "";
    }
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      return "";
    }
    return selectedMemberId.toString();
  };

  const invid = getInvid();
  const isConsolidatedView = selectedMemberId === 0 || selectedMemberId === "0";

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
    staleTime: 30 * 1000,
  });

  const cartCount = cartData?.items?.length || 0;

  return (
    <View style={styles.headerIcons}>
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

export default function ScreenerStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Screener"
        component={ScreenerScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="search" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Fund Screener</Text>
            </View>
          ),
          headerLeft: () => null,
          headerRight: () => <HeaderIcons />,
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
          headerRight: () => <HeaderIcons />,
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
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginRight: 4,
  },
  iconButton: {
    padding: 6,
  },
  rmButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    top: 0,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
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
});

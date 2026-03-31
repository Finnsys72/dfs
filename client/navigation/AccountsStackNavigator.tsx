import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useTheme } from "@/hooks/useTheme";
import AccountsScreen from "@/screens/AccountsScreen";
import FamilyMembersScreen from "@/screens/FamilyMembersScreen";
import ChangePasswordScreen from "@/screens/ChangePasswordScreen";
import SupportTicketScreen from "@/screens/SupportTicketScreen";
import TradingAccountsScreen from "@/screens/TradingAccountsScreen";
import ReferUsScreen from "@/screens/ReferUsScreen";
import DeleteAccountScreen from "@/screens/DeleteAccountScreen";

export type AccountsStackParamList = {
  Accounts: undefined;
  FamilyMembers: undefined;
  ChangePassword: undefined;
  SupportTicket: undefined;
  TradingAccounts: undefined;
  ReferUs: undefined;
  DeleteAccount: undefined;
};

const Stack = createNativeStackNavigator<AccountsStackParamList>();

function HeaderTitle({ icon, label }: { icon: keyof typeof Feather.glyphMap; label: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.headerTitleRow}>
      <Feather name={icon} size={20} color={theme.primary} />
      <Text style={[styles.headerTitleText, { color: theme.text }]}>{label}</Text>
    </View>
  );
}

export default function AccountsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });
  const { theme } = useTheme();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Accounts"
        component={AccountsScreen}
        options={({ navigation: nav }) => ({
          headerTitle: () => <HeaderTitle icon="user" label="Account" />,
          headerLeft: () => (
            <HeaderButton onPress={() => nav.getParent()?.navigate("DashboardTab")}>
              <Feather name="x" size={22} color={theme.text} />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="FamilyMembers"
        component={FamilyMembersScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="users" label="Family Members" />,
        }}
      />
      <Stack.Screen
        name="ChangePassword"
        component={ChangePasswordScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="key" label="Change Password" />,
        }}
      />
      <Stack.Screen
        name="SupportTicket"
        component={SupportTicketScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="life-buoy" label="Raise a Ticket" />,
        }}
      />
      <Stack.Screen
        name="TradingAccounts"
        component={TradingAccountsScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="briefcase" label="MF Trading Acc(s)" />,
        }}
      />
      <Stack.Screen
        name="ReferUs"
        component={ReferUsScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="gift" label="Refer Us" />,
        }}
      />
      <Stack.Screen
        name="DeleteAccount"
        component={DeleteAccountScreen}
        options={{
          headerTitle: () => <HeaderTitle icon="trash-2" label="Delete Account" />,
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
  },
});

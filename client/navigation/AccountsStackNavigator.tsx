import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { HeaderButton } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import AccountsScreen from "@/screens/AccountsScreen";
import FamilyMembersScreen from "@/screens/FamilyMembersScreen";
import ChangePasswordScreen from "@/screens/ChangePasswordScreen";

export type AccountsStackParamList = {
  Accounts: undefined;
  FamilyMembers: undefined;
  ChangePassword: undefined;
};

const Stack = createNativeStackNavigator<AccountsStackParamList>();

export default function AccountsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Accounts"
        component={AccountsScreen}
        options={({ navigation: nav }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="user" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Account</Text>
            </View>
          ),
          headerLeft: () => (
            <HeaderButton onPress={() => nav.getParent()?.navigate("DashboardTab")}>
              <Feather name="x" size={22} color="#0A4D68" />
            </HeaderButton>
          ),
        })}
      />
      <Stack.Screen
        name="FamilyMembers"
        component={FamilyMembersScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="users" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Family Members</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="ChangePassword"
        component={ChangePasswordScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="key" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Change Password</Text>
            </View>
          ),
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
});

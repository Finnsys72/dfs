import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import AccountsScreen from "@/screens/AccountsScreen";

export type AccountsStackParamList = {
  Accounts: undefined;
};

const Stack = createNativeStackNavigator<AccountsStackParamList>();

export default function AccountsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Accounts"
        component={AccountsScreen}
        options={{
          headerTitle: "Account",
        }}
      />
    </Stack.Navigator>
  );
}

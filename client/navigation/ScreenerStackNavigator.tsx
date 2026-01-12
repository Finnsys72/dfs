import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import ScreenerScreen from "@/screens/ScreenerScreen";

export type ScreenerStackParamList = {
  Screener: undefined;
};

const Stack = createNativeStackNavigator<ScreenerStackParamList>();

export default function ScreenerStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Screener"
        component={ScreenerScreen}
        options={{
          headerTitle: "Fund Screener",
        }}
      />
    </Stack.Navigator>
  );
}

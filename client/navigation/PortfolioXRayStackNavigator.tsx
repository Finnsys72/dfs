import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import PortfolioXRayScreen from "@/screens/PortfolioXRayScreen";

export type PortfolioXRayStackParamList = {
  PortfolioXRay: undefined;
};

const Stack = createNativeStackNavigator<PortfolioXRayStackParamList>();

export default function PortfolioXRayStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="PortfolioXRay"
        component={PortfolioXRayScreen}
        options={{
          headerTitle: "Portfolio X-Ray",
        }}
      />
    </Stack.Navigator>
  );
}

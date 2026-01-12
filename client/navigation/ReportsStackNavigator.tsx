import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import OrderStatusScreen from "@/screens/OrderStatusScreen";

export type ReportsStackParamList = {
  OrderStatus: undefined;
};

const Stack = createNativeStackNavigator<ReportsStackParamList>();

export default function ReportsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="OrderStatus"
        component={OrderStatusScreen}
        options={{
          headerTitle: "Order Status",
        }}
      />
    </Stack.Navigator>
  );
}

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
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
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="file-text" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Order Status</Text>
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

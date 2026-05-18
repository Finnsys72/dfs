import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import CalculatorsScreen from "@/screens/CalculatorsScreen";
import CalculatorPlaceholderScreen from "@/screens/CalculatorPlaceholderScreen";

export type CalculatorsStackParamList = {
  CalculatorsMenu: undefined;
  CalculatorPlaceholder: { id: string; label: string };
};

const Stack = createNativeStackNavigator<CalculatorsStackParamList>();

export default function CalculatorsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="CalculatorsMenu"
        component={CalculatorsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="percent" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Financial Illustrations</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="CalculatorPlaceholder"
        component={CalculatorPlaceholderScreen}
        options={({ route }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="tool" size={18} color="#0A4D68" />
              <Text style={styles.headerTitleText} numberOfLines={1}>
                {(route.params as any)?.label ?? "Calculator"}
              </Text>
            </View>
          ),
        })}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitleText: { fontSize: 17, fontWeight: "600", color: "#000", maxWidth: 240 },
});

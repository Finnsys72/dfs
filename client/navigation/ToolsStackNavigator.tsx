import React from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import ToolsMenuScreen from "@/screens/ToolsMenuScreen";
import ReportsStackNavigator from "@/navigation/ReportsStackNavigator";
import CalculatorsStackNavigator from "@/navigation/CalculatorsStackNavigator";

export type ToolsStackParamList = {
  ToolsMenu: undefined;
  ReportsStack: undefined;
  CalculatorsStack: undefined;
};

const Stack = createNativeStackNavigator<ToolsStackParamList>();

export default function ToolsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="ToolsMenu"
        component={ToolsMenuScreen}
        options={({ navigation }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="grid" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Tools</Text>
            </View>
          ),
          headerLeft: () => (
            <Pressable
              onPress={() => navigation.getParent()?.navigate("DashboardTab")}
              style={styles.backButton}
            >
              <Feather name="chevron-left" size={24} color="#0A4D68" />
            </Pressable>
          ),
        })}
      />
      <Stack.Screen
        name="ReportsStack"
        component={ReportsStackNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="CalculatorsStack"
        component={CalculatorsStackNavigator}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  headerTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  headerTitleText: { fontSize: 17, fontWeight: "600", color: "#000" },
  backButton: { padding: 4, marginLeft: -4 },
});

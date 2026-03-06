import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import TargetsScreen from "@/screens/TargetsScreen";
import CreateGoalScreen from "@/screens/CreateGoalScreen";
import GoalMappedSchemesScreen from "@/screens/GoalMappedSchemesScreen";

export type TargetsStackParamList = {
  Targets: undefined;
  CreateGoal: undefined;
  EditGoal: { gid: string };
  GoalMappedSchemes: { gid: string; goalName?: string };
};

const Stack = createNativeStackNavigator<TargetsStackParamList>();

export default function TargetsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Targets"
        component={TargetsScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="target" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Financial Targets</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="CreateGoal"
        component={CreateGoalScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="plus-circle" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Create Goal</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="EditGoal"
        component={CreateGoalScreen}
        options={{
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="edit-2" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Edit Goal</Text>
            </View>
          ),
        }}
      />
      <Stack.Screen
        name="GoalMappedSchemes"
        component={GoalMappedSchemesScreen}
        options={{
          headerTitle: "Schemes Mapped to Goal",
          headerBackVisible: true,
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

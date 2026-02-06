import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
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
        options={({ navigation }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="pie-chart" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Portfolio X-Ray</Text>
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
          headerRight: () => (
            <Pressable
              onPress={() => navigation.getParent()?.navigate("DashboardTab", { screen: "YourRM" })}
              style={({ pressed }) => [styles.rmButton, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.rmText}>RM</Text>
            </Pressable>
          ),
        })}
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
  backButton: {
    padding: 4,
    marginRight: 4,
  },
  rmButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#0A4D68",
  },
  rmText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
  },
});

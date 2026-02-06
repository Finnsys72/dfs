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
});

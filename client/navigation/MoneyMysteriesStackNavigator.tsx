import React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import MoneyMysteriesScreen from "@/screens/MoneyMysteriesScreen";
import BlogViewerScreen from "@/screens/BlogViewerScreen";

export type MoneyMysteriesStackParamList = {
  MoneyMysteries: undefined;
  BlogViewer: { url: string; title: string };
};

const Stack = createNativeStackNavigator<MoneyMysteriesStackParamList>();

export default function MoneyMysteriesStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="MoneyMysteries"
        component={MoneyMysteriesScreen}
        options={({ navigation }) => ({
          headerTitle: () => (
            <View style={styles.headerTitleRow}>
              <Feather name="book-open" size={20} color="#0A4D68" />
              <Text style={styles.headerTitleText}>Money Mysteries</Text>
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
        name="BlogViewer"
        component={BlogViewerScreen}
        options={{
          headerTitle: "Article",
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
  backButton: {
    padding: 4,
    marginRight: 4,
  },
});

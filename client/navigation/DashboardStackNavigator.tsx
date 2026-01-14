import React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import DashboardScreen from "@/screens/DashboardScreen";
import FolioDetailsScreen from "@/screens/FolioDetailsScreen";
import { ThemedText } from "@/components/ThemedText";
import { BorderRadius } from "@/constants/theme";

export type DashboardStackParamList = {
  Dashboard: undefined;
  FolioDetails: undefined;
};

const Stack = createNativeStackNavigator<DashboardStackParamList>();

function HeaderAvatar() {
  const { theme } = useTheme();
  const { user } = useAuth();
  
  const initials = user?.invname
    ? user.invname.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
    : 'U';

  return (
    <Pressable style={({ pressed }) => [styles.avatarContainer, { opacity: pressed ? 0.7 : 1 }]}>
      <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
        <ThemedText style={[styles.avatarText, { color: theme.buttonText }]}>
          {initials}
        </ThemedText>
      </View>
    </Pressable>
  );
}

export default function DashboardStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: true });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          headerTitle: "",
          headerRight: () => <HeaderAvatar />,
        }}
      />
      <Stack.Screen
        name="FolioDetails"
        component={FolioDetailsScreen}
        options={{
          headerTitle: "Folio Details",
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  avatarContainer: {
    marginRight: 4,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 14,
    fontWeight: "600",
  },
});

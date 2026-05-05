import React from "react";
import { StyleSheet } from "react-native";
import { NavigationContainer, DefaultTheme, DarkTheme } from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";

import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";
import { Colors } from "@/constants/theme";

import RootStackNavigator from "@/navigation/RootStackNavigator";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { UpdateGate } from "@/components/UpdateGate";
import { AuthProvider } from "@/contexts/AuthContext";
import { FamilyProvider } from "@/contexts/FamilyContext";
import { RedemptionsProvider } from "@/contexts/RedemptionsContext";
import { AgingProvider } from "@/contexts/AgingContext";
import { P2PProvider } from "@/contexts/P2PContext";
import { WealthChartProvider } from "@/contexts/WealthChartContext";
import { ThemeProvider, useThemeContext } from "@/contexts/ThemeContext";

const LightNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: Colors.light.backgroundRoot,
    card: Colors.light.cardBackground,
    text: Colors.light.text,
    border: Colors.light.border,
    primary: Colors.light.primary,
  },
};

const DarkNavTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: Colors.dark.backgroundRoot,
    card: Colors.dark.cardBackground,
    text: Colors.dark.text,
    border: Colors.dark.border,
    primary: Colors.dark.primary,
  },
};

function AppContent() {
  const { resolvedScheme } = useThemeContext();
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={styles.root}>
        <KeyboardProvider>
          <NavigationContainer theme={resolvedScheme === "dark" ? DarkNavTheme : LightNavTheme}>
            <RootStackNavigator />
          </NavigationContainer>
          <StatusBar style={resolvedScheme === "dark" ? "light" : "dark"} />
        </KeyboardProvider>
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <UpdateGate>
        <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <FamilyProvider>
              <RedemptionsProvider>
                <AgingProvider>
                  <P2PProvider>
                    <WealthChartProvider>
                      <AppContent />
                    </WealthChartProvider>
                  </P2PProvider>
                </AgingProvider>
              </RedemptionsProvider>
            </FamilyProvider>
          </AuthProvider>
        </ThemeProvider>
        </QueryClientProvider>
      </UpdateGate>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

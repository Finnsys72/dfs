import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import * as Updates from "expo-updates";
import { ThemedText } from "@/components/ThemedText";
import { Colors } from "@/constants/theme";

type Props = {
  children: React.ReactNode;
};

export function UpdateGate({ children }: Props) {
  const [checking, setChecking] = useState<boolean>(Platform.OS !== "web");
  const [statusText, setStatusText] = useState<string>("Checking for updates...");

  useEffect(() => {
    let cancelled = false;

    async function run() {
      if (Platform.OS === "web") {
        setChecking(false);
        return;
      }
      if (__DEV__ || !Updates.isEnabled) {
        setChecking(false);
        return;
      }

      try {
        const result = await Updates.checkForUpdateAsync();
        if (cancelled) return;

        if (result.isAvailable) {
          setStatusText("Downloading update...");
          await Updates.fetchUpdateAsync();
          if (cancelled) return;
          setStatusText("Applying update...");
          await Updates.reloadAsync();
          return;
        }
      } catch {
      }

      if (!cancelled) setChecking(false);
    }

    run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (checking) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={Colors.light.primary} />
        <ThemedText style={styles.text}>{statusText}</ThemedText>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 24,
  },
  text: {
    marginTop: 16,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },
});

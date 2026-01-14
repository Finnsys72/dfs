import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { useAuth } from "@/contexts/AuthContext";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

type Props = {
  navigation: NativeStackNavigationProp<any>;
};

export default function NoAUMDashboardScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigation.reset({
      index: 0,
      routes: [{ name: "Auth" }],
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + Spacing.xl }]}>
      <View style={styles.header}>
        <ThemedText style={styles.appName}>Durga Financial Services</ThemedText>
        <Pressable onPress={handleLogout} style={styles.logoutButton}>
          <Feather name="log-out" size={20} color="#848E9C" />
        </Pressable>
      </View>

      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Feather name="pie-chart" size={80} color="#F0B90B" />
        </View>

        <ThemedText style={styles.welcomeText}>
          Welcome, {user?.invname || "Investor"}
        </ThemedText>

        <ThemedText style={styles.title}>No Portfolio Found</ThemedText>

        <ThemedText style={styles.description}>
          You don't have any investments yet. Start your investment journey with us to build your portfolio and achieve your financial goals.
        </ThemedText>

        <Pressable style={styles.primaryButton}>
          <ThemedText style={styles.primaryButtonText}>Start Investing</ThemedText>
        </Pressable>

        <Pressable style={styles.secondaryButton}>
          <Feather name="phone" size={18} color="#F0B90B" style={styles.buttonIcon} />
          <ThemedText style={styles.secondaryButtonText}>Contact Your Advisor</ThemedText>
        </Pressable>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
        <ThemedText style={styles.complianceText}>
          AMFI Registered Mutual Fund Distributor
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.xl,
  },
  appName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#F0B90B",
  },
  logoutButton: {
    padding: Spacing.sm,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  iconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "#F8F9FA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing["2xl"],
  },
  welcomeText: {
    fontSize: 14,
    color: "#848E9C",
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#1E2329",
    marginBottom: Spacing.lg,
    textAlign: "center",
  },
  description: {
    fontSize: 15,
    color: "#848E9C",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: Spacing["3xl"],
    paddingHorizontal: Spacing.lg,
  },
  primaryButton: {
    backgroundColor: "#F0B90B",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.lg,
    width: "100%",
    alignItems: "center",
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1E2329",
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["2xl"],
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: "#F0B90B",
    width: "100%",
  },
  buttonIcon: {
    marginRight: Spacing.sm,
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: "500",
    color: "#F0B90B",
  },
  footer: {
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
  },
  complianceText: {
    fontSize: 12,
    color: "#848E9C",
    textAlign: "center",
  },
});

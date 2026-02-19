import React from "react";
import { View, StyleSheet, Image, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, BorderRadius, Typography } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Onboarding">;
};

export default function OnboardingScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();

  const handleSelection = (type: "new" | "existing") => {
    if (type === "new") {
      navigation.navigate("MobileOTPLogin");
    } else {
      navigation.navigate("ExistingUserLogin");
    }
  };

  return (
    <LinearGradient
      colors={["#D0EDE7", "#E2ECF7", "#F5F7FA", "#FFFFFF"]}
      locations={[0, 0.3, 0.65, 1]}
      style={[
        styles.container,
        {
          paddingTop: insets.top + Spacing["5xl"] + 20,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
    >
      <View style={styles.logoContainer}>
        <Image
          source={require("../../assets/images/company-logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <ThemedText style={styles.complianceText}>
          AMFI Registered Mutual Fund Distributor
        </ThemedText>
      </View>

      <ThemedText style={[styles.title, { color: "#1E2329" }]}>
        Tell us about{"\n"}yourself!
      </ThemedText>

      <View style={styles.optionsContainer}>
        <Pressable
          style={styles.optionCard}
          onPress={() => handleSelection("new")}
        >
          <View style={styles.optionContent}>
            <ThemedText style={[styles.optionTitle, { color: "#1E2329" }]}>
              I'm new to investing
            </ThemedText>
            <ThemedText style={[styles.optionDescription, { color: "#848E9C" }]}>
              I want to learn about mutual funds and start my investment journey.
            </ThemedText>
          </View>
          <Feather name="arrow-right" size={20} color="#C4C4C4" />
        </Pressable>

        <Pressable
          style={styles.optionCard}
          onPress={() => handleSelection("existing")}
        >
          <View style={styles.optionContent}>
            <ThemedText style={[styles.optionTitle, { color: "#1E2329" }]}>
              I'm an Existing Investor with DFS
            </ThemedText>
            <ThemedText style={[styles.optionDescription, { color: "#848E9C" }]}>
              I'm experienced with mutual funds and want to manage my portfolio.
            </ThemedText>
          </View>
          <Feather name="arrow-right" size={20} color="#C4C4C4" />
        </Pressable>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: Spacing["3xl"],
  },
  complianceText: {
    fontSize: 11,
    color: "#848E9C",
    marginTop: Spacing.md,
  },
  logo: {
    width: 200,
    height: 60,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: Spacing["4xl"],
    lineHeight: 40,
  },
  optionsContainer: {
    gap: Spacing.lg,
  },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },
  optionContent: {
    flex: 1,
    marginRight: Spacing.md,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  optionDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
});

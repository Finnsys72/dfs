import React from "react";
import { View, StyleSheet, Pressable, ImageBackground } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

import authBgTexture from "../../assets/images/auth-bg-texture.png";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "ExistingUserLogin">;
};

export default function ExistingUserLoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();

  return (
    <ImageBackground
      source={authBgTexture}
      style={[styles.container]}
      resizeMode="cover"
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.md,
          },
        ]}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={24} color="#1E2329" />
        </Pressable>
        <View style={styles.headerRight}>
          <Pressable style={styles.helpButton} onPress={() => {}}>
            <Feather name="headphones" size={22} color="#1E2329" />
          </Pressable>
          <Pressable
            style={styles.closeButton}
            onPress={() => navigation.popToTop()}
          >
            <Feather name="x" size={22} color="#1E2329" />
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.content,
          {
            paddingBottom: insets.bottom + Spacing.xl,
          },
        ]}
      >
        <ThemedText style={[styles.title, { color: "#1E2329" }]}>
          Welcome Back!
        </ThemedText>
        <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
          Choose how you'd like to sign in
        </ThemedText>

        <View style={styles.optionsContainer}>
          <Pressable
            style={styles.optionCard}
            onPress={() => navigation.navigate("MobileOTPLogin")}
            testID="button-mobile-otp"
          >
            <View style={[styles.iconContainer, { backgroundColor: "#E8F4F8" }]}>
              <Feather name="smartphone" size={22} color="#0A4D68" />
            </View>
            <View style={styles.optionContent}>
              <ThemedText style={[styles.optionTitle, { color: "#1E2329" }]}>
                Login via Mobile OTP
              </ThemedText>
              <ThemedText style={[styles.optionDescription, { color: "#848E9C" }]}>
                We'll send a verification code to your registered mobile number
              </ThemedText>
            </View>
            <Feather name="chevron-right" size={20} color="#C4C4C4" />
          </Pressable>

          <Pressable
            style={styles.optionCard}
            onPress={() => navigation.navigate("UsernamePasswordLogin")}
            testID="button-username-password"
          >
            <View style={[styles.iconContainer, { backgroundColor: "#E8F4FD" }]}>
              <Feather name="lock" size={22} color="#3B82F6" />
            </View>
            <View style={styles.optionContent}>
              <ThemedText style={[styles.optionTitle, { color: "#1E2329" }]}>
                Login with Username & Password
              </ThemedText>
              <ThemedText style={[styles.optionDescription, { color: "#848E9C" }]}>
                Use your registered username and password
              </ThemedText>
            </View>
            <Feather name="chevron-right" size={20} color="#C4C4C4" />
          </Pressable>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  backButton: {
    padding: Spacing.sm,
  },
  headerRight: {
    flexDirection: "row",
    gap: Spacing.lg,
  },
  helpButton: {
    padding: Spacing.sm,
  },
  closeButton: {
    padding: Spacing.sm,
  },
  content: {
    flex: 1,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["3xl"],
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    marginBottom: Spacing["3xl"],
  },
  optionsContainer: {
    gap: Spacing.lg,
  },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.lg,
  },
  optionContent: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  optionDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
});

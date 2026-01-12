import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Colors, Spacing, BorderRadius, Typography } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Login">;
};

export default function LoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const handleContinue = () => {
    if (phoneNumber.length >= 10 && agreedToTerms) {
      navigation.navigate("OTPVerification", { phoneNumber });
    }
  };

  const canContinue = phoneNumber.length >= 10 && agreedToTerms;

  return (
    <View style={[styles.container, { backgroundColor: "#0B0E11" }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.md,
            backgroundColor: "#0B0E11",
          },
        ]}
      >
        <View style={styles.headerContent}>
          <Pressable
            style={styles.helpButton}
            onPress={() => {}}
          >
            <Feather name="headphones" size={22} color="#EAECEF" />
          </Pressable>
          <Pressable
            style={styles.closeButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="x" size={22} color="#EAECEF" />
          </Pressable>
        </View>
      </View>

      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={[styles.formContainer, { backgroundColor: "#FFFFFF" }]}>
          <ThemedText style={[styles.title, { color: "#1E2329" }]}>
            Welcome to Durga Financial
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Mobile Number
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#F5F5F5" }]}>
              <ThemedText style={[styles.countryCode, { color: "#1E2329" }]}>
                +91
              </ThemedText>
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your mobile number"
                placeholderTextColor="#848E9C"
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                keyboardType="phone-pad"
                maxLength={10}
                testID="input-phone"
              />
            </View>
          </View>

          <Pressable
            style={styles.termsRow}
            onPress={() => setAgreedToTerms(!agreedToTerms)}
          >
            <View
              style={[
                styles.checkbox,
                {
                  borderColor: agreedToTerms ? "#F0B90B" : "#848E9C",
                  backgroundColor: agreedToTerms ? "#F0B90B" : "transparent",
                },
              ]}
            >
              {agreedToTerms ? (
                <Feather name="check" size={14} color="#1E2329" />
              ) : null}
            </View>
            <ThemedText style={[styles.termsText, { color: "#1E2329" }]}>
              By continuing, I agree to the{" "}
              <ThemedText style={styles.termsLink}>Terms of Service</ThemedText>
              {" "}and{" "}
              <ThemedText style={styles.termsLink}>Privacy Policy</ThemedText>
            </ThemedText>
          </Pressable>

          <Pressable
            style={[
              styles.continueButton,
              {
                backgroundColor: canContinue ? "#F0B90B" : "#F5F5F5",
              },
            ]}
            onPress={handleContinue}
            disabled={!canContinue}
            testID="button-continue"
          >
            <ThemedText
              style={[
                styles.continueButtonText,
                { color: canContinue ? "#1E2329" : "#848E9C" },
              ]}
            >
              Continue
            </ThemedText>
          </Pressable>

          <View style={styles.dividerRow}>
            <View style={[styles.divider, { backgroundColor: "#E0E0E0" }]} />
            <ThemedText style={[styles.dividerText, { color: "#848E9C" }]}>
              or
            </ThemedText>
            <View style={[styles.divider, { backgroundColor: "#E0E0E0" }]} />
          </View>

          <Pressable
            style={[styles.ssoButton, { backgroundColor: "#FFFFFF", borderColor: "#E0E0E0" }]}
            onPress={() => {}}
          >
            <Feather name="mail" size={20} color="#1E2329" />
            <ThemedText style={[styles.ssoButtonText, { color: "#1E2329" }]}>
              Continue with Google
            </ThemedText>
          </Pressable>

          <Pressable
            style={[styles.ssoButton, { backgroundColor: "#FFFFFF", borderColor: "#E0E0E0" }]}
            onPress={() => {}}
          >
            <Feather name="smartphone" size={20} color="#1E2329" />
            <ThemedText style={[styles.ssoButtonText, { color: "#1E2329" }]}>
              Continue with Apple
            </ThemedText>
          </Pressable>

          <View style={styles.footerLinks}>
            <ThemedText style={[styles.footerLink, { color: "#F0B90B" }]}>
              Sign up as an entity
            </ThemedText>
            <ThemedText style={[styles.footerDivider, { color: "#848E9C" }]}>
              {" "}or{" "}
            </ThemedText>
            <ThemedText style={[styles.footerLink, { color: "#F0B90B" }]}>
              Log in
            </ThemedText>
          </View>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: Spacing.lg,
  },
  helpButton: {
    padding: Spacing.sm,
  },
  closeButton: {
    padding: Spacing.sm,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  formContainer: {
    flex: 1,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["3xl"],
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: Spacing["3xl"],
  },
  inputSection: {
    marginBottom: Spacing.xl,
  },
  inputLabel: {
    fontSize: 14,
    marginBottom: Spacing.sm,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.lg,
    height: 52,
  },
  countryCode: {
    fontSize: 16,
    fontWeight: "500",
    marginRight: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  termsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: Spacing.xl,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
    marginTop: 2,
  },
  termsText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  termsLink: {
    color: "#F0B90B",
    textDecorationLine: "underline",
  },
  continueButton: {
    height: 52,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    paddingHorizontal: Spacing.lg,
    fontSize: 14,
  },
  ssoButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 52,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: Spacing.md,
  },
  ssoButtonText: {
    fontSize: 16,
    fontWeight: "500",
  },
  footerLinks: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.xl,
  },
  footerLink: {
    fontSize: 14,
  },
  footerDivider: {
    fontSize: 14,
  },
});

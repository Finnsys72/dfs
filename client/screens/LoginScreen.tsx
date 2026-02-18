import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  ImageBackground,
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
    <ImageBackground source={require('../../assets/images/dashboard-bg.png')} style={[styles.container]} resizeMode="cover">
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 30,
            backgroundColor: "#FFFFFF",
          },
        ]}
      >
        <View style={styles.headerContent}>
          <Pressable
            style={styles.helpButton}
            onPress={() => {}}
          >
            <Feather name="headphones" size={22} color="#1E2329" />
          </Pressable>
          <Pressable
            style={styles.closeButton}
            onPress={() => navigation.goBack()}
          >
            <Feather name="x" size={22} color="#1E2329" />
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
            <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" }]}>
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
                  borderColor: agreedToTerms ? "#0A4D68" : "#848E9C",
                  backgroundColor: agreedToTerms ? "#0A4D68" : "transparent",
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
                backgroundColor: canContinue ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleContinue}
            disabled={!canContinue}
            testID="button-continue"
          >
            <ThemedText
              style={[
                styles.continueButtonText,
                { color: canContinue ? "#FFFFFF" : "#848E9C" },
              ]}
            >
              Continue
            </ThemedText>
          </Pressable>

          <Pressable style={styles.footerLinks} onPress={() => navigation.navigate("ExistingUserLogin")}>
            <ThemedText style={[styles.footerLink, { color: "#0A4D68" }]}>
              Sign-in as an Existing User
            </ThemedText>
          </Pressable>
        </View>
      </KeyboardAwareScrollViewCompat>
    </ImageBackground>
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
    color: "#0A4D68",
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
  footerLinks: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: Spacing.xl,
  },
  footerLink: {
    fontSize: 14,
  },
});

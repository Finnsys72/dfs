import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { apiRequest } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "MobileOTPLogin">;
};

export default function MobileOTPLoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [phoneNumber, setPhoneNumber] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSendOTP = async () => {
    if (phoneNumber.length !== 10) return;

    setIsLoading(true);
    setErrorMessage(null);
    try {
      const response = await apiRequest("POST", "/api/auth/send-otp", {
        mobile: phoneNumber,
      });
      
      const data = await response.json();
      
      if (data.success) {
        navigation.navigate("OTPVerification", { phoneNumber });
      } else {
        setErrorMessage(data.message || "Failed to send OTP. Please try again.");
      }
    } catch (error) {
      setErrorMessage("Unable to send OTP. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const canContinue = phoneNumber.length === 10 && !isLoading;

  return (
    <View style={[styles.container, { backgroundColor: "#FFFFFF" }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 30,
            backgroundColor: "#FFFFFF",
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

      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={[styles.formContainer, { backgroundColor: "#FFFFFF" }]}>
          <ThemedText style={[styles.title, { color: "#1E2329" }]}>
            Login with Mobile OTP
          </ThemedText>
          <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
            Enter your registered mobile number to receive a verification code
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
                editable={!isLoading}
                testID="input-phone"
              />
            </View>
          </View>

          {errorMessage ? (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={16} color="#E63946" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.continueButton,
              {
                backgroundColor: canContinue ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleSendOTP}
            disabled={!canContinue}
            testID="button-send-otp"
          >
            {isLoading ? (
              <ActivityIndicator color="#1E2329" />
            ) : (
              <ThemedText
                style={[
                  styles.continueButtonText,
                  { color: canContinue ? "#FFFFFF" : "#848E9C" },
                ]}
              >
                Send OTP
              </ThemedText>
            )}
          </Pressable>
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
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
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
  continueButton: {
    height: 52,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  errorText: {
    color: "#E63946",
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
});

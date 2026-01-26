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
import { getApiUrl } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "ForgotPassword">;
};

export default function ForgotPasswordScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleResetPassword = async () => {
    if (!email.trim()) return;

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/auth/forgot-password", baseUrl);

      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccessMessage(data.message || "Password reset instructions have been sent to your registered email/mobile.");
      } else {
        setErrorMessage(data.message || "Failed to send reset instructions. Please try again.");
      }
    } catch (error: any) {
      setErrorMessage(`Connection Error: ${error?.message || "Please try again."}`);
    } finally {
      setIsLoading(false);
    }
  };

  const canSubmit = email.trim().length > 0;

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
          <View style={styles.iconContainer}>
            <Feather name="key" size={48} color="#0A4D68" />
          </View>

          <ThemedText style={[styles.title, { color: "#1E2329" }]}>
            Forgot Password?
          </ThemedText>
          <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
            Enter your registered email or username and we'll send you instructions to reset your password.
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Email / Username
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" }]}>
              <Feather name="mail" size={20} color="#848E9C" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your email or username"
                placeholderTextColor="#848E9C"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                testID="input-email"
              />
            </View>
          </View>

          {successMessage ? (
            <View style={styles.successContainer}>
              <Feather name="check-circle" size={16} color="#00C896" />
              <ThemedText style={styles.successText}>{successMessage}</ThemedText>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={16} color="#F6465D" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.submitButton,
              {
                backgroundColor: canSubmit && !isLoading ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleResetPassword}
            disabled={!canSubmit || isLoading}
            testID="button-submit"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <ThemedText
                style={[
                  styles.submitButtonText,
                  { color: canSubmit ? "#FFFFFF" : "#848E9C" },
                ]}
              >
                Send Reset Instructions
              </ThemedText>
            )}
          </Pressable>

          <Pressable
            style={styles.backToLogin}
            onPress={() => navigation.goBack()}
          >
            <Feather name="arrow-left" size={16} color="#0A4D68" />
            <ThemedText style={[styles.backToLoginText, { color: "#0A4D68" }]}>
              Back to Login
            </ThemedText>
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  formContainer: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["2xl"],
  },
  iconContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: Spacing["3xl"],
    textAlign: "center",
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
  inputIcon: {
    marginRight: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  successContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#E8FDF5",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  successText: {
    flex: 1,
    color: "#00C896",
    fontSize: 14,
    lineHeight: 20,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FEF2F2",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  errorText: {
    flex: 1,
    color: "#F6465D",
    fontSize: 14,
    lineHeight: 20,
  },
  submitButton: {
    height: 52,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xl,
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  backToLogin: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  backToLoginText: {
    fontSize: 14,
    fontWeight: "500",
  },
});

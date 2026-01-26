import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/hooks/useTheme";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AccountsStackParamList } from "@/navigation/AccountsStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AccountsStackParamList, "ChangePassword">;
};

export default function ChangePasswordScreen({ navigation }: Props) {
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user } = useAuth();
  
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const validatePassword = (password: string): string[] => {
    const errors: string[] = [];
    if (password.length < 8) errors.push("At least 8 characters");
    if (!/[A-Z]/.test(password)) errors.push("One uppercase letter");
    if (!/[a-z]/.test(password)) errors.push("One lowercase letter");
    if (!/[0-9]/.test(password)) errors.push("One number");
    return errors;
  };

  const passwordErrors = validatePassword(newPassword);
  const passwordsMatch = newPassword === confirmPassword && confirmPassword.length > 0;

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) return;
    if (passwordErrors.length > 0) {
      setErrorMessage("Please ensure your password meets all requirements.");
      return;
    }
    if (!passwordsMatch) {
      setErrorMessage("New passwords do not match.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/auth/change-password", baseUrl);

      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user?.usr,
          currentPassword,
          newPassword,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccessMessage(data.message || "Password changed successfully!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setTimeout(() => navigation.goBack(), 2000);
      } else {
        setErrorMessage(data.message || "Failed to change password. Please check your current password.");
      }
    } catch (error: any) {
      setErrorMessage(`Connection Error: ${error?.message || "Please try again."}`);
    } finally {
      setIsLoading(false);
    }
  };

  const canSubmit = currentPassword.length > 0 && 
                    newPassword.length > 0 && 
                    confirmPassword.length > 0 && 
                    passwordErrors.length === 0 && 
                    passwordsMatch;

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingTop: headerHeight + Spacing.lg, paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={[styles.card, { backgroundColor: theme.cardBackground }]}>
          <View style={styles.iconContainer}>
            <View style={[styles.iconCircle, { backgroundColor: theme.primary + "15" }]}>
              <Feather name="lock" size={32} color={theme.primary} />
            </View>
          </View>

          <ThemedText style={[styles.title, { color: theme.text }]}>
            Change Password
          </ThemedText>
          <ThemedText style={[styles.subtitle, { color: theme.textSecondary }]}>
            Create a strong password to keep your account secure
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
              Current Password
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Enter current password"
                placeholderTextColor={theme.textTertiary}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry={!showCurrentPassword}
                autoCapitalize="none"
                testID="input-current-password"
              />
              <Pressable onPress={() => setShowCurrentPassword(!showCurrentPassword)}>
                <Feather
                  name={showCurrentPassword ? "eye-off" : "eye"}
                  size={20}
                  color={theme.textTertiary}
                />
              </Pressable>
            </View>
          </View>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
              New Password
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Enter new password"
                placeholderTextColor={theme.textTertiary}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry={!showNewPassword}
                autoCapitalize="none"
                testID="input-new-password"
              />
              <Pressable onPress={() => setShowNewPassword(!showNewPassword)}>
                <Feather
                  name={showNewPassword ? "eye-off" : "eye"}
                  size={20}
                  color={theme.textTertiary}
                />
              </Pressable>
            </View>
            {newPassword.length > 0 ? (
              <View style={styles.requirementsContainer}>
                {["At least 8 characters", "One uppercase letter", "One lowercase letter", "One number"].map((req, idx) => {
                  const isMet = !passwordErrors.includes(req);
                  return (
                    <View key={idx} style={styles.requirementRow}>
                      <Feather
                        name={isMet ? "check-circle" : "circle"}
                        size={14}
                        color={isMet ? "#00C896" : theme.textTertiary}
                      />
                      <ThemedText style={[styles.requirementText, { color: isMet ? "#00C896" : theme.textTertiary }]}>
                        {req}
                      </ThemedText>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
              Confirm New Password
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: theme.backgroundSecondary, borderColor: confirmPassword.length > 0 ? (passwordsMatch ? "#00C896" : "#F6465D") : theme.border }]}>
              <TextInput
                style={[styles.input, { color: theme.text }]}
                placeholder="Confirm new password"
                placeholderTextColor={theme.textTertiary}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showConfirmPassword}
                autoCapitalize="none"
                testID="input-confirm-password"
              />
              <Pressable onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                <Feather
                  name={showConfirmPassword ? "eye-off" : "eye"}
                  size={20}
                  color={theme.textTertiary}
                />
              </Pressable>
            </View>
            {confirmPassword.length > 0 ? (
              <View style={styles.matchIndicator}>
                <Feather
                  name={passwordsMatch ? "check-circle" : "x-circle"}
                  size={14}
                  color={passwordsMatch ? "#00C896" : "#F6465D"}
                />
                <ThemedText style={[styles.matchText, { color: passwordsMatch ? "#00C896" : "#F6465D" }]}>
                  {passwordsMatch ? "Passwords match" : "Passwords do not match"}
                </ThemedText>
              </View>
            ) : null}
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
                backgroundColor: canSubmit && !isLoading ? theme.primary : theme.backgroundSecondary,
              },
            ]}
            onPress={handleChangePassword}
            disabled={!canSubmit || isLoading}
            testID="button-change-password"
          >
            {isLoading ? (
              <ActivityIndicator color={theme.buttonText} />
            ) : (
              <ThemedText
                style={[
                  styles.submitButtonText,
                  { color: canSubmit ? theme.buttonText : theme.textTertiary },
                ]}
              >
                Change Password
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
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  card: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
  },
  iconContainer: {
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: Spacing.xs,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: Spacing.xl,
    textAlign: "center",
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    fontSize: 14,
    marginBottom: Spacing.sm,
    fontWeight: "500",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    height: 52,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  requirementsContainer: {
    marginTop: Spacing.sm,
    gap: 4,
  },
  requirementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  requirementText: {
    fontSize: 12,
  },
  matchIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    marginTop: Spacing.xs,
  },
  matchText: {
    fontSize: 12,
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
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
});

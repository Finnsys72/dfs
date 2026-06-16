import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Modal,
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
  const { user, logout } = useAuth();
  
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [responsePopup, setResponsePopup] = useState<{
    visible: boolean;
    success: boolean;
    code: number;
    message: string;
  }>({
    visible: false,
    success: false,
    code: 0,
    message: "",
  });

  const validatePassword = (password: string): string[] => {
    const errors: string[] = [];
    if (password.length < 6) errors.push("At least 6 characters");
    if (!/[0-9]/.test(password)) errors.push("At least 1 number");
    if (/\s/.test(password)) errors.push("No spaces allowed");
    return errors;
  };

  const passwordErrors = validatePassword(newPassword);
  const passwordsMatch = newPassword === confirmPassword && confirmPassword.length > 0;

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) return;
    if (passwordErrors.length > 0) {
      setResponsePopup({
        visible: true,
        success: false,
        code: 0,
        message: "Please ensure your password meets all requirements.",
      });
      return;
    }
    if (!passwordsMatch) {
      setResponsePopup({
        visible: true,
        success: false,
        code: 0,
        message: "New passwords do not match.",
      });
      return;
    }

    setIsLoading(true);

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
      const code = data.code ?? (data.success ? 1 : 0);

      setResponsePopup({
        visible: true,
        success: data.success,
        code: code,
        message: data.success 
          ? "Password changed successfully! Please login with your new password." 
          : (data.message || "Failed to change password."),
      });

      if (data.success) {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (error: any) {
      setResponsePopup({
        visible: true,
        success: false,
        code: 0,
        message: `Connection Error: ${error?.message || "Please try again."}`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  const closePopup = async () => {
    setResponsePopup({ ...responsePopup, visible: false });
    if (responsePopup.success) {
      await logout();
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
              <Pressable onPress={() => setShowCurrentPassword(!showCurrentPassword)} hitSlop={8} style={{ padding: 6 }}>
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
              <Pressable onPress={() => setShowNewPassword(!showNewPassword)} hitSlop={8} style={{ padding: 6 }}>
                <Feather
                  name={showNewPassword ? "eye-off" : "eye"}
                  size={20}
                  color={theme.textTertiary}
                />
              </Pressable>
            </View>
            {newPassword.length > 0 ? (
              <View style={styles.requirementsContainer}>
                {["At least 6 characters", "At least 1 number", "No spaces allowed"].map((req, idx) => {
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
              <Pressable onPress={() => setShowConfirmPassword(!showConfirmPassword)} hitSlop={8} style={{ padding: 6 }}>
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

      <Modal
        visible={responsePopup.visible}
        transparent
        animationType="fade"
        onRequestClose={closePopup}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalIconContainer, { backgroundColor: responsePopup.code === 1 ? "#00C89620" : "#F6465D20" }]}>
              <Feather 
                name={responsePopup.code === 1 ? "check-circle" : "x-circle"} 
                size={48} 
                color={responsePopup.code === 1 ? "#00C896" : "#F6465D"} 
              />
            </View>
            
            <ThemedText style={[styles.modalTitle, { color: responsePopup.code === 1 ? "#00C896" : "#F6465D" }]}>
              {responsePopup.code === 1 ? "Success!" : "Failed"}
            </ThemedText>
            
            <ThemedText style={styles.modalMessage}>
              {responsePopup.message}
            </ThemedText>

            <View style={styles.modalCodeBadge}>
              <ThemedText style={styles.modalCodeText}>
                Response Code: {responsePopup.code}
              </ThemedText>
            </View>

            <Pressable
              style={[styles.modalButton, { backgroundColor: responsePopup.code === 1 ? "#00C896" : "#F6465D" }]}
              onPress={closePopup}
            >
              <ThemedText style={styles.modalButtonText}>
                {responsePopup.code === 1 ? "Login Now" : "Try Again"}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
  },
  modalIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  modalMessage: {
    fontSize: 14,
    color: "#1E2329",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  modalCodeBadge: {
    backgroundColor: "#F5F5F5",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    marginBottom: Spacing.xl,
  },
  modalCodeText: {
    fontSize: 12,
    color: "#848E9C",
  },
  modalButton: {
    width: "100%",
    height: 48,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FFFFFF",
  },
});

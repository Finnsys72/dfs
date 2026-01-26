import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Modal,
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

type ResponsePopup = {
  visible: boolean;
  success: boolean;
  code: number;
  message: string;
};

export default function ForgotPasswordScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [responsePopup, setResponsePopup] = useState<ResponsePopup>({
    visible: false,
    success: false,
    code: 0,
    message: "",
  });

  const handleSubmit = async () => {
    if (!email.trim()) return;

    setIsLoading(true);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/auth/forgot-password", baseUrl);

      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      const data = await response.json();

      setResponsePopup({
        visible: true,
        success: data.success,
        code: data.code,
        message: data.message,
      });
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

  const closePopup = () => {
    setResponsePopup({ ...responsePopup, visible: false });
    if (responsePopup.success) {
      navigation.goBack();
    }
  };

  const getPopupIcon = () => {
    if (responsePopup.code === 1) return "check-circle";
    if (responsePopup.code === -4) return "alert-triangle";
    return "x-circle";
  };

  const getPopupColor = () => {
    if (responsePopup.code === 1) return "#00C896";
    if (responsePopup.code === -4) return "#E5A525";
    return "#F6465D";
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
            <View style={styles.iconCircle}>
              <Feather name="mail" size={48} color="#0A4D68" />
            </View>
          </View>

          <ThemedText style={[styles.title, { color: "#1E2329" }]}>
            Share your Email to get your Password
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Enter Now
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" }]}>
              <Feather name="mail" size={20} color="#848E9C" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your email address"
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

          <Pressable
            style={[
              styles.submitButton,
              {
                backgroundColor: canSubmit && !isLoading ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleSubmit}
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
                Submit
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

      <Modal
        visible={responsePopup.visible}
        transparent
        animationType="fade"
        onRequestClose={closePopup}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={[styles.modalIconContainer, { backgroundColor: getPopupColor() + "20" }]}>
              <Feather name={getPopupIcon()} size={48} color={getPopupColor()} />
            </View>
            
            <ThemedText style={[styles.modalTitle, { color: getPopupColor() }]}>
              {responsePopup.code === 1 ? "Success!" : responsePopup.code === -4 ? "Email Failed" : "Not Found"}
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
              style={[styles.modalButton, { backgroundColor: getPopupColor() }]}
              onPress={closePopup}
            >
              <ThemedText style={styles.modalButtonText}>
                {responsePopup.success ? "Done" : "Try Again"}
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
    paddingTop: Spacing["3xl"],
  },
  iconContainer: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  iconCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "#E8F4F8",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: Spacing["2xl"],
    textAlign: "center",
    lineHeight: 30,
  },
  inputSection: {
    marginBottom: Spacing.xl,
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
    paddingHorizontal: Spacing.lg,
    height: 56,
  },
  inputIcon: {
    marginRight: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  submitButton: {
    height: 52,
    borderRadius: BorderRadius.sm,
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

import React, { useState, useRef, useEffect } from "react";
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
import { useAuth } from "@/contexts/AuthContext";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "OTPVerification">;
  route: RouteProp<AuthStackParamList, "OTPVerification">;
};

export default function OTPVerificationScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { phoneNumber } = route.params;
  const { login } = useAuth();
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(30);
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const inputRefs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleOtpChange = (value: string, index: number) => {
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOTP = async () => {
    const otpCode = otp.join("");
    if (otpCode.length !== 4) return;

    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const response = await apiRequest("POST", "/api/auth/verify-otp", {
        mobile: phoneNumber,
        otp: otpCode,
      });
      
      const data = await response.json();
      
      if (!data.success) {
        setErrorMessage(data.message || "Invalid OTP. Please try again.");
        return;
      }

      if (data.multipleUsers) {
        navigation.navigate("InvestorSelection", {
          phoneNumber,
          otp: otpCode,
          users: data.users,
        });
      } else if (data.user) {
        const hasPortfolio = data.hasPortfolio !== false;
        await login(data.user, hasPortfolio);
        navigation.getParent()?.navigate("ClientDetailsLanding", {
          hasPortfolio,
          clientData: data.user,
        });
      }
    } catch (error) {
      setErrorMessage("Unable to verify OTP. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || isResending) return;

    setIsResending(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const response = await apiRequest("POST", "/api/auth/send-otp", {
        mobile: phoneNumber,
      });
      
      const data = await response.json();
      
      if (data.success) {
        setResendTimer(30);
        setOtp(["", "", "", ""]);
        setSuccessMessage("OTP sent successfully");
      } else {
        setErrorMessage(data.message || "Failed to resend OTP. Please try again.");
      }
    } catch (error) {
      setErrorMessage("Unable to resend OTP. Please check your connection and try again.");
    } finally {
      setIsResending(false);
    }
  };

  const canContinue = otp.every((digit) => digit !== "") && !isLoading;
  const maskedPhone = `+91 ${phoneNumber.slice(0, 2)}****${phoneNumber.slice(-2)}`;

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
            Verify your mobile
          </ThemedText>

          <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
            A 4-digit code has been sent to {maskedPhone}. Please enter it within the next 30 minutes.
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Verification Code
            </ThemedText>
            <View style={styles.otpContainer}>
              <View style={styles.otpBoxRow}>
                {otp.map((digit, index) => (
                  <View
                    key={index}
                    style={[
                      styles.otpBox,
                      {
                        borderColor: digit ? "#0A4D68" : "#C4C4C4",
                        borderWidth: digit ? 2 : 1,
                      },
                    ]}
                  >
                    <TextInput
                      ref={(ref) => { inputRefs.current[index] = ref; }}
                      style={[styles.otpInput, { color: "#1E2329" }]}
                      value={digit}
                      onChangeText={(value) => handleOtpChange(value.slice(-1), index)}
                      onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
                      keyboardType="number-pad"
                      maxLength={1}
                      editable={!isLoading}
                      testID={`input-otp-${index}`}
                    />
                  </View>
                ))}
              </View>
              <View style={styles.codeSentBadge}>
                <ThemedText style={[styles.codeSentText, { color: "#848E9C" }]}>
                  Code Sent
                </ThemedText>
                <Feather name="info" size={14} color="#848E9C" />
              </View>
            </View>
          </View>

          {errorMessage ? (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={16} color="#E63946" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          {successMessage ? (
            <View style={styles.successContainer}>
              <Feather name="check-circle" size={16} color="#22C55E" />
              <ThemedText style={styles.successText}>{successMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.continueButton,
              {
                backgroundColor: canContinue ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleVerifyOTP}
            disabled={!canContinue}
            testID="button-verify"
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
                Continue
              </ThemedText>
            )}
          </Pressable>

          <Pressable onPress={handleResend} disabled={resendTimer > 0 || isResending}>
            <ThemedText
              style={[
                styles.resendText,
                { color: resendTimer > 0 ? "#848E9C" : "#0A4D68" },
              ]}
            >
              {isResending
                ? "Sending..."
                : resendTimer > 0
                ? `Didn't receive the code? Resend in ${resendTimer}s`
                : "Didn't receive the code? Resend"}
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
    marginBottom: Spacing.lg,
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
  otpContainer: {
    gap: Spacing.sm,
  },
  otpBoxRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.md,
  },
  otpBox: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.sm,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  otpInput: {
    fontSize: 24,
    fontWeight: "600",
    width: "100%",
    textAlign: "center",
    height: "100%",
  },
  codeSentBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: Spacing.xs,
  },
  codeSentText: {
    fontSize: 12,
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
  resendText: {
    fontSize: 14,
    textAlign: "center",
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
  successContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  successText: {
    color: "#22C55E",
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
});

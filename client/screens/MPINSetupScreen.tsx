import React, { useState, useRef, useEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Animated,
  Platform,
  Keyboard,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";

export default function MPINSetupScreen() {
  const insets = useSafeAreaInsets();
  const { user, setMpinStatus, completeMpinSetup } = useAuth();
  const [step, setStep] = useState<"create" | "confirm">("create");
  const [mpin, setMpin] = useState(["", "", "", ""]);
  const [confirmMpin, setConfirmMpin] = useState(["", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const inputRefs = useRef<(TextInput | null)[]>([]);
  const confirmInputRefs = useRef<(TextInput | null)[]>([]);
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setTimeout(() => inputRefs.current[0]?.focus(), 500);
  }, []);

  const triggerShake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleDigitChange = (text: string, index: number, isConfirm: boolean) => {
    const digit = text.replace(/[^0-9]/g, "");
    if (digit.length > 1) return;

    if (isConfirm) {
      const newArr = [...confirmMpin];
      newArr[index] = digit;
      setConfirmMpin(newArr);
      if (digit && index < 3) {
        confirmInputRefs.current[index + 1]?.focus();
      }
    } else {
      const newArr = [...mpin];
      newArr[index] = digit;
      setMpin(newArr);
      if (digit && index < 3) {
        inputRefs.current[index + 1]?.focus();
      }
    }
    setErrorMessage(null);
  };

  const handleKeyPress = (e: any, index: number, isConfirm: boolean) => {
    if (e.nativeEvent.key === "Backspace") {
      const arr = isConfirm ? confirmMpin : mpin;
      if (!arr[index] && index > 0) {
        const refs = isConfirm ? confirmInputRefs : inputRefs;
        refs.current[index - 1]?.focus();
      }
    }
  };

  const handleContinue = () => {
    const pin = mpin.join("");
    if (pin.length !== 4) {
      setErrorMessage("Please enter all 4 digits");
      triggerShake();
      return;
    }

    if (pin === "0000" || pin === "1234" || pin === "1111" || pin === "2222" ||
        pin === "3333" || pin === "4444" || pin === "5555" || pin === "6666" ||
        pin === "7777" || pin === "8888" || pin === "9999") {
      setErrorMessage("Please choose a stronger PIN");
      triggerShake();
      return;
    }

    Keyboard.dismiss();
    setStep("confirm");
    setErrorMessage(null);
    setTimeout(() => confirmInputRefs.current[0]?.focus(), 300);
  };

  const handleSetMpin = async () => {
    const pin = mpin.join("");
    const confirm = confirmMpin.join("");

    if (confirm.length !== 4) {
      setErrorMessage("Please enter all 4 digits");
      triggerShake();
      return;
    }

    if (pin !== confirm) {
      setErrorMessage("PINs do not match. Please try again.");
      setConfirmMpin(["", "", "", ""]);
      triggerShake();
      confirmInputRefs.current[0]?.focus();
      return;
    }

    Keyboard.dismiss();
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/mpin/set", baseUrl);
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usr: user?.usr,
          pwd: user?.pwd,
          mpin: pin,
        }),
      });

      const data = await response.json();
      if (data.success) {
        await setMpinStatus(true);
        completeMpinSetup();
      } else {
        setErrorMessage(data.message || "Failed to set MPIN");
        triggerShake();
      }
    } catch (error) {
      setErrorMessage("Network error. Please try again.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkip = () => {
    completeMpinSetup();
  };

  const handleBack = () => {
    setStep("create");
    setConfirmMpin(["", "", "", ""]);
    setErrorMessage(null);
  };

  const renderPinInputs = (values: string[], isConfirm: boolean) => {
    const refs = isConfirm ? confirmInputRefs : inputRefs;
    return (
      <Animated.View style={[styles.pinContainer, { transform: [{ translateX: shakeAnim }] }]}>
        {values.map((digit, index) => (
          <View key={index} style={[styles.pinBox, digit ? styles.pinBoxFilled : null]}>
            <TextInput
              ref={(ref) => { refs.current[index] = ref; }}
              style={styles.pinInput}
              value={digit}
              onChangeText={(text) => handleDigitChange(text, index, isConfirm)}
              onKeyPress={(e) => handleKeyPress(e, index, isConfirm)}
              keyboardType="number-pad"
              maxLength={1}
              secureTextEntry
              selectTextOnFocus
              testID={`mpin-${isConfirm ? "confirm" : "create"}-${index}`}
            />
          </View>
        ))}
      </Animated.View>
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + Spacing["2xl"], paddingBottom: insets.bottom + Spacing.xl }]}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      <View style={styles.header}>
        {step === "confirm" ? (
          <Pressable onPress={handleBack} style={styles.backButton}>
            <Feather name="arrow-left" size={24} color="#0A4D68" />
          </Pressable>
        ) : null}
        <Pressable onPress={handleSkip} style={styles.skipButton}>
          <ThemedText style={styles.skipText}>Skip for now</ThemedText>
        </Pressable>
      </View>

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Feather name="lock" size={40} color="#FFFFFF" />
        </View>

        <ThemedText style={styles.title}>
          {step === "create" ? "Set Your MPIN" : "Confirm Your MPIN"}
        </ThemedText>
        <ThemedText style={styles.subtitle}>
          {step === "create"
            ? "Create a 4-digit PIN for quick and secure access to your account"
            : "Re-enter your 4-digit PIN to confirm"}
        </ThemedText>

        {renderPinInputs(step === "create" ? mpin : confirmMpin, step === "confirm")}

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color="#DC2626" />
            <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
          </View>
        ) : null}

        <Pressable
          style={[styles.button, isLoading ? styles.buttonDisabled : null]}
          onPress={step === "create" ? handleContinue : handleSetMpin}
          disabled={isLoading}
          testID="mpin-submit-button"
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <ThemedText style={styles.buttonText}>
              {step === "create" ? "Continue" : "Set MPIN"}
            </ThemedText>
          )}
        </Pressable>
      </View>

      <View style={styles.footer}>
        <View style={styles.securityNote}>
          <Feather name="shield" size={16} color="#6B7280" />
          <ThemedText style={styles.securityText}>
            Your MPIN is securely encrypted and stored
          </ThemedText>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
  },
  header: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  backButton: {
    position: "absolute",
    left: 0,
    padding: Spacing.xs,
  },
  skipButton: {
    padding: Spacing.xs,
  },
  skipText: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "500",
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 60,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#0A4D68",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing["2xl"],
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    color: "#0A4D68",
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: Spacing["3xl"],
    paddingHorizontal: Spacing.xl,
  },
  pinContainer: {
    flexDirection: "row",
    gap: 16,
    marginBottom: Spacing["2xl"],
  },
  pinBox: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    borderWidth: 2,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },
  pinBoxFilled: {
    borderColor: "#0A4D68",
    backgroundColor: "#F0F9FF",
  },
  pinInput: {
    fontSize: 24,
    fontWeight: "700",
    color: "#0A4D68",
    textAlign: "center",
    width: "100%",
    height: "100%",
    ...Platform.select({
      web: { outlineStyle: "none" as any },
    }),
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  errorText: {
    fontSize: 13,
    color: "#DC2626",
    fontWeight: "500",
  },
  button: {
    backgroundColor: "#0A4D68",
    paddingVertical: 16,
    paddingHorizontal: 48,
    borderRadius: BorderRadius.lg,
    minWidth: 200,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  footer: {
    alignItems: "center",
  },
  securityNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  securityText: {
    fontSize: 12,
    color: "#6B7280",
  },
});

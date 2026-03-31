import React, { useState, useRef, useEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  Keyboard,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { getApiUrl, invalidateAllCacheOnUnlock } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";

export default function MPINLockScreen() {
  const insets = useSafeAreaInsets();
  const { user, unlockMpin, logout } = useAuth();
  const [mpin, setMpin] = useState(["", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  const inputRefs = useRef<(TextInput | null)[]>([]);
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

  const handleDigitChange = (text: string, index: number) => {
    const digit = text.replace(/[^0-9]/g, "");
    if (digit.length > 1) return;

    const newArr = [...mpin];
    newArr[index] = digit;
    setMpin(newArr);
    if (digit && index < 3) inputRefs.current[index + 1]?.focus();
    setErrorMessage(null);

    if (digit && index === 3) {
      const fullPin = newArr.join("");
      if (fullPin.length === 4) {
        Keyboard.dismiss();
        setTimeout(() => verifyPin(fullPin), 200);
      }
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === "Backspace") {
      if (!mpin[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    }
  };

  const verifyPin = async (pin: string) => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/mpin/verify", baseUrl);
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usr: user?.usr, mpin: pin }),
      });

      const data = await response.json();
      if (data.success) {
        if (user?.usr) {
          invalidateAllCacheOnUnlock(user.usr);
        }
        unlockMpin();
      } else if (data.code === "MPIN_NOT_FOUND") {
        setErrorMessage("Your MPIN has expired. Please login again to set a new one.");
        setMpin(["", "", "", ""]);
        triggerShake();
        setTimeout(async () => {
          await logout();
        }, 3000);
      } else if (data.code === "MPIN_ERROR" || !response.ok) {
        setErrorMessage("Server error. Please try again in a moment.");
        setMpin(["", "", "", ""]);
        inputRefs.current[0]?.focus();
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        setMpin(["", "", "", ""]);
        triggerShake();
        inputRefs.current[0]?.focus();

        if (newAttempts >= 5) {
          setErrorMessage("Too many failed attempts. Please login again.");
          setTimeout(async () => {
            await logout();
          }, 2000);
        } else {
          setErrorMessage(`Incorrect PIN. ${5 - newAttempts} attempt${5 - newAttempts === 1 ? "" : "s"} remaining.`);
        }
      }
    } catch (error) {
      setErrorMessage("Network error. Please try again.");
      setMpin(["", "", "", ""]);
      triggerShake();
      inputRefs.current[0]?.focus();
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPin = async () => {
    await logout();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      contentContainerStyle={[styles.container, { paddingTop: insets.top + Spacing["2xl"], paddingBottom: insets.bottom + Spacing.xl }]}
      keyboardShouldPersistTaps="handled"
      bounces={false}
    >
      <View style={styles.mainContent}>
        <Image
          source={require("../../assets/images/company-logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <ThemedText style={styles.welcomeText}>Welcome back</ThemedText>
        {(user?.invname && !user.invname.includes('@')) ? (
          <ThemedText style={styles.userName}>{user.invname}</ThemedText>
        ) : null}

        <View style={styles.pinSection}>
          <ThemedText style={styles.enterPinText}>Enter your MPIN to continue</ThemedText>

          <Animated.View style={[styles.pinContainer, { transform: [{ translateX: shakeAnim }] }]}>
            {mpin.map((digit, index) => (
              <View key={index} style={[styles.pinBox, digit ? styles.pinBoxFilled : null]}>
                <TextInput
                  ref={(ref) => { inputRefs.current[index] = ref; }}
                  style={styles.pinInput}
                  value={digit}
                  onChangeText={(text) => handleDigitChange(text, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                  keyboardType="number-pad"
                  maxLength={1}
                  secureTextEntry
                  selectTextOnFocus
                  testID={`mpin-lock-${index}`}
                />
              </View>
            ))}
          </Animated.View>
        </View>

        {isLoading ? (
          <ActivityIndicator color="#0A4D68" size="large" style={{ marginBottom: Spacing.xl }} />
        ) : null}

        {errorMessage ? (
          <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color="#DC2626" />
            <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
          </View>
        ) : null}

        <Pressable onPress={handleForgotPin} style={styles.forgotButton} testID="forgot-pin-button">
          <ThemedText style={styles.forgotText}>Forgot MPIN?</ThemedText>
        </Pressable>
        <ThemedText style={styles.forgotHint}>You will need to login again and set a new PIN</ThemedText>
      </View>

      <View style={styles.bottomActions}>
        <Pressable onPress={handleForgotPin} style={styles.logoutLink} testID="logout-button">
          <Feather name="log-out" size={16} color="#6B7280" />
          <ThemedText style={styles.logoutText}>Login with different account</ThemedText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
  },
  mainContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 40,
  },
  logo: {
    width: 160,
    height: 80,
    marginBottom: Spacing["2xl"],
    marginTop: Spacing["2xl"],
  },
  welcomeText: {
    fontSize: 16,
    color: "#6B7280",
    marginBottom: Spacing.xs,
  },
  userName: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0A4D68",
    marginBottom: Spacing.xl,
  },
  pinSection: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: Spacing.lg,
  },
  enterPinText: {
    fontSize: 14,
    color: "#9CA3AF",
    marginBottom: Spacing["2xl"],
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
    borderWidth: 3,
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
  forgotButton: {
    padding: Spacing.sm,
  },
  forgotText: {
    fontSize: 14,
    color: "#0A4D68",
    fontWeight: "600",
  },
  forgotHint: {
    fontSize: 12,
    color: "#9CA3AF",
    marginTop: 2,
  },
  bottomActions: {
    alignItems: "center",
    paddingBottom: Spacing.md,
  },
  logoutLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: Spacing.sm,
  },
  logoutText: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "500",
  },
});

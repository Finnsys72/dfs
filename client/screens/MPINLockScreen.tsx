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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";

type ForgotPinStep = "none" | "reauth" | "newpin" | "confirmpin";

export default function MPINLockScreen() {
  const insets = useSafeAreaInsets();
  const { user, unlockMpin, logout, setMpinStatus } = useAuth();
  const [mpin, setMpin] = useState(["", "", "", ""]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  const [forgotStep, setForgotStep] = useState<ForgotPinStep>("none");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newMpin, setNewMpin] = useState(["", "", "", ""]);
  const [confirmNewMpin, setConfirmNewMpin] = useState(["", "", "", ""]);

  const inputRefs = useRef<(TextInput | null)[]>([]);
  const newPinRefs = useRef<(TextInput | null)[]>([]);
  const confirmPinRefs = useRef<(TextInput | null)[]>([]);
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

  const handleDigitChange = (text: string, index: number, target: "main" | "new" | "confirm") => {
    const digit = text.replace(/[^0-9]/g, "");
    if (digit.length > 1) return;

    let arr: string[];
    let setter: (v: string[]) => void;
    let refs: React.MutableRefObject<(TextInput | null)[]>;

    if (target === "main") { arr = [...mpin]; setter = setMpin; refs = inputRefs; }
    else if (target === "new") { arr = [...newMpin]; setter = setNewMpin; refs = newPinRefs; }
    else { arr = [...confirmNewMpin]; setter = setConfirmNewMpin; refs = confirmPinRefs; }

    arr[index] = digit;
    setter(arr);
    if (digit && index < 3) refs.current[index + 1]?.focus();
    setErrorMessage(null);

    if (target === "main" && digit && index === 3) {
      const fullPin = arr.join("");
      if (fullPin.length === 4) {
        setTimeout(() => verifyPin(fullPin), 200);
      }
    }
  };

  const handleKeyPress = (e: any, index: number, target: "main" | "new" | "confirm") => {
    if (e.nativeEvent.key === "Backspace") {
      const arr = target === "main" ? mpin : target === "new" ? newMpin : confirmNewMpin;
      const refs = target === "main" ? inputRefs : target === "new" ? newPinRefs : confirmPinRefs;
      if (!arr[index] && index > 0) {
        refs.current[index - 1]?.focus();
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
        unlockMpin();
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        setMpin(["", "", "", ""]);
        triggerShake();
        inputRefs.current[0]?.focus();

        if (newAttempts >= 5) {
          setErrorMessage("Too many failed attempts. Please login with your credentials.");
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

  const handleForgotPin = () => {
    setForgotStep("reauth");
    setErrorMessage(null);
    setPassword("");
  };

  const handleReauth = async () => {
    if (!password.trim()) {
      setErrorMessage("Please enter your password");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/auth/login", baseUrl);
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: user?.usr,
          password: password,
        }),
      });

      const data = await response.json();
      if (data.success) {
        setForgotStep("newpin");
        setPassword("");
        setTimeout(() => newPinRefs.current[0]?.focus(), 300);
      } else {
        setErrorMessage("Invalid password. Please try again.");
        triggerShake();
      }
    } catch (error) {
      setErrorMessage("Network error. Please try again.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewPinContinue = () => {
    const pin = newMpin.join("");
    if (pin.length !== 4) {
      setErrorMessage("Please enter all 4 digits");
      triggerShake();
      return;
    }
    setForgotStep("confirmpin");
    setErrorMessage(null);
    setTimeout(() => confirmPinRefs.current[0]?.focus(), 300);
  };

  const handleResetMpin = async () => {
    const pin = newMpin.join("");
    const confirm = confirmNewMpin.join("");

    if (confirm.length !== 4) {
      setErrorMessage("Please enter all 4 digits");
      triggerShake();
      return;
    }

    if (pin !== confirm) {
      setErrorMessage("PINs do not match. Please try again.");
      setConfirmNewMpin(["", "", "", ""]);
      triggerShake();
      confirmPinRefs.current[0]?.focus();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/mpin/reset", baseUrl);
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usr: user?.usr,
          pwd: user?.pwd,
          newMpin: pin,
        }),
      });

      const data = await response.json();
      if (data.success) {
        await setMpinStatus(true);
        unlockMpin();
      } else {
        setErrorMessage(data.message || "Failed to reset MPIN");
        triggerShake();
      }
    } catch (error) {
      setErrorMessage("Network error. Please try again.");
      triggerShake();
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogoutInstead = async () => {
    await logout();
  };

  const renderPinInputs = (values: string[], target: "main" | "new" | "confirm") => {
    const refsMap = { main: inputRefs, new: newPinRefs, confirm: confirmPinRefs };
    const refs = refsMap[target];
    return (
      <Animated.View style={[styles.pinContainer, { transform: [{ translateX: shakeAnim }] }]}>
        {values.map((digit, index) => (
          <View key={index} style={[styles.pinBox, digit ? styles.pinBoxFilled : null]}>
            <TextInput
              ref={(ref) => { refs.current[index] = ref; }}
              style={styles.pinInput}
              value={digit}
              onChangeText={(text) => handleDigitChange(text, index, target)}
              onKeyPress={(e) => handleKeyPress(e, index, target)}
              keyboardType="number-pad"
              maxLength={1}
              secureTextEntry
              selectTextOnFocus
              testID={`mpin-lock-${target}-${index}`}
            />
          </View>
        ))}
      </Animated.View>
    );
  };

  if (forgotStep === "reauth") {
    return (
      <View style={[styles.container, { paddingTop: insets.top + Spacing["2xl"], paddingBottom: insets.bottom + Spacing.xl }]}>
        <View style={styles.header}>
          <Pressable onPress={() => { setForgotStep("none"); setErrorMessage(null); }} style={styles.backButton}>
            <Feather name="arrow-left" size={24} color="#0A4D68" />
          </Pressable>
        </View>
        <View style={styles.content}>
          <View style={styles.iconCircle}>
            <Feather name="key" size={40} color="#FFFFFF" />
          </View>
          <ThemedText style={styles.title}>Verify Identity</ThemedText>
          <ThemedText style={styles.subtitle}>
            Enter your password to reset your MPIN
          </ThemedText>

          <View style={styles.passwordContainer}>
            <View style={styles.passwordInputWrapper}>
              <Feather name="lock" size={20} color="#9CA3AF" style={styles.inputIcon} />
              <TextInput
                style={styles.passwordInput}
                value={password}
                onChangeText={(text) => { setPassword(text); setErrorMessage(null); }}
                placeholder="Enter your password"
                placeholderTextColor="#9CA3AF"
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                testID="forgot-pin-password"
              />
              <Pressable onPress={() => setShowPassword(!showPassword)}>
                <Feather name={showPassword ? "eye-off" : "eye"} size={20} color="#9CA3AF" />
              </Pressable>
            </View>
          </View>

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={16} color="#DC2626" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[styles.button, isLoading ? styles.buttonDisabled : null]}
            onPress={handleReauth}
            disabled={isLoading}
            testID="verify-identity-button"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <ThemedText style={styles.buttonText}>Verify & Continue</ThemedText>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  if (forgotStep === "newpin" || forgotStep === "confirmpin") {
    return (
      <View style={[styles.container, { paddingTop: insets.top + Spacing["2xl"], paddingBottom: insets.bottom + Spacing.xl }]}>
        <View style={styles.header}>
          <Pressable
            onPress={() => {
              if (forgotStep === "confirmpin") {
                setForgotStep("newpin");
                setConfirmNewMpin(["", "", "", ""]);
              } else {
                setForgotStep("reauth");
                setNewMpin(["", "", "", ""]);
              }
              setErrorMessage(null);
            }}
            style={styles.backButton}
          >
            <Feather name="arrow-left" size={24} color="#0A4D68" />
          </Pressable>
        </View>
        <View style={styles.content}>
          <View style={styles.iconCircle}>
            <Feather name="refresh-cw" size={40} color="#FFFFFF" />
          </View>
          <ThemedText style={styles.title}>
            {forgotStep === "newpin" ? "Set New MPIN" : "Confirm New MPIN"}
          </ThemedText>
          <ThemedText style={styles.subtitle}>
            {forgotStep === "newpin"
              ? "Create a new 4-digit PIN"
              : "Re-enter your new PIN to confirm"}
          </ThemedText>

          {renderPinInputs(
            forgotStep === "newpin" ? newMpin : confirmNewMpin,
            forgotStep === "newpin" ? "new" : "confirm"
          )}

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={16} color="#DC2626" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[styles.button, isLoading ? styles.buttonDisabled : null]}
            onPress={forgotStep === "newpin" ? handleNewPinContinue : handleResetMpin}
            disabled={isLoading}
            testID="reset-mpin-button"
          >
            {isLoading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <ThemedText style={styles.buttonText}>
                {forgotStep === "newpin" ? "Continue" : "Reset MPIN"}
              </ThemedText>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + Spacing["2xl"], paddingBottom: insets.bottom + Spacing.xl }]}>
      <View style={styles.mainContent}>
        <Image
          source={require("../../attached_assets/company_logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <ThemedText style={styles.welcomeText}>Welcome back</ThemedText>
        {user?.invname ? (
          <ThemedText style={styles.userName}>{user.invname}</ThemedText>
        ) : null}

        <ThemedText style={styles.enterPinText}>Enter your MPIN to continue</ThemedText>

        {renderPinInputs(mpin, "main")}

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
      </View>

      <View style={styles.bottomActions}>
        <Pressable onPress={handleLogoutInstead} style={styles.logoutLink} testID="logout-button">
          <Feather name="log-out" size={16} color="#6B7280" />
          <ThemedText style={styles.logoutText}>Login with different account</ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: Spacing.xl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  backButton: {
    padding: Spacing.xs,
  },
  mainContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 40,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 60,
  },
  logo: {
    width: 160,
    height: 80,
    marginBottom: Spacing["2xl"],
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
  enterPinText: {
    fontSize: 14,
    color: "#9CA3AF",
    marginBottom: Spacing["2xl"],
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
  forgotButton: {
    padding: Spacing.sm,
  },
  forgotText: {
    fontSize: 14,
    color: "#0A4D68",
    fontWeight: "600",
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
  passwordContainer: {
    width: "100%",
    marginBottom: Spacing.xl,
  },
  passwordInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#E5E7EB",
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    backgroundColor: "#F9FAFB",
    height: 52,
  },
  inputIcon: {
    marginRight: Spacing.sm,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    color: "#1F2937",
    height: "100%",
    ...Platform.select({
      web: { outlineStyle: "none" as any },
    }),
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
});

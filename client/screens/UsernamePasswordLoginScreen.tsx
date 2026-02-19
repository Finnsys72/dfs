import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  ImageBackground,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { getApiUrl } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

import authBgTexture from "../../assets/images/auth-bg-texture.png";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "UsernamePasswordLogin">;
};

export default function UsernamePasswordLoginScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) return;

    setIsLoading(true);
    setErrorMessage(null);
    
    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/auth/login", baseUrl);
      
      const response = await fetch(url.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password: password,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        const hasPortfolio = data.code === 1;
        setErrorMessage(null);
        // Pass portfolioData from login response to avoid double API call
        await login(data.user, hasPortfolio, true, data.portfolioData);
      } else {
        const msg = data.code === -1 
          ? `Code -1: Login Error - ${data.message || "Invalid username or password"}`
          : data.code === 0
          ? `Code 0: No Portfolio - ${data.message || "Redirecting..."}`
          : data.message || "Login failed";
        setErrorMessage(msg);
      }
    } catch (error: any) {
      setErrorMessage(`Connection Error: ${error?.message || "Please try again."}`);
    } finally {
      setIsLoading(false);
    }
  };

  const canLogin = username.trim().length > 0 && password.length > 0;

  return (
    <ImageBackground
      source={authBgTexture}
      style={[styles.container]}
      resizeMode="cover"
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 30,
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
        <View style={styles.formContainer}>
          <ThemedText style={[styles.title, { color: "#1E2329" }]}>
            Login with Password
          </ThemedText>
          <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
            Enter your registered username and password
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Username / Email
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" }]}>
              <Feather name="user" size={20} color="#848E9C" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your username or email"
                placeholderTextColor="#848E9C"
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                testID="input-username"
              />
            </View>
          </View>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Password
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" }]}>
              <Feather name="lock" size={20} color="#848E9C" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your password"
                placeholderTextColor="#848E9C"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                testID="input-password"
              />
              <Pressable onPress={() => setShowPassword(!showPassword)}>
                <Feather
                  name={showPassword ? "eye-off" : "eye"}
                  size={20}
                  color="#848E9C"
                />
              </Pressable>
            </View>
          </View>

          <Pressable 
            style={styles.forgotPassword}
            onPress={() => navigation.navigate("ForgotPassword")}
          >
            <ThemedText style={[styles.forgotPasswordText, { color: "#0A4D68" }]}>
              Forgot Password?
            </ThemedText>
          </Pressable>

          {errorMessage ? (
            <View style={styles.errorContainer}>
              <Feather name="alert-circle" size={16} color="#F6465D" />
              <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
            </View>
          ) : null}

          <Pressable
            style={[
              styles.loginButton,
              {
                backgroundColor: canLogin && !isLoading ? "#0A4D68" : "#E5E5E5",
              },
            ]}
            onPress={handleLogin}
            disabled={!canLogin || isLoading}
            testID="button-login"
          >
            {isLoading ? (
              <ActivityIndicator color="#1E2329" />
            ) : (
              <ThemedText
                style={[
                  styles.loginButtonText,
                  { color: canLogin ? "#FFFFFF" : "#848E9C" },
                ]}
              >
                Login
              </ThemedText>
            )}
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
    marginBottom: Spacing.lg,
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
    marginRight: Spacing.lg,
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
    paddingLeft: Spacing.xs,
  },
  forgotPassword: {
    alignSelf: "flex-end",
    marginBottom: Spacing.xl,
  },
  forgotPasswordText: {
    fontSize: 14,
  },
  loginButton: {
    height: 52,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
  },
  loginButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF5F5",
    borderWidth: 1,
    borderColor: "#F6465D",
    borderRadius: BorderRadius.xs,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  errorText: {
    flex: 1,
    fontSize: 14,
    color: "#F6465D",
    lineHeight: 20,
  },
});

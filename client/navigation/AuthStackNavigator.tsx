import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SplashScreen from "@/screens/SplashScreen";
import OnboardingScreen from "@/screens/OnboardingScreen";
import LoginScreen from "@/screens/LoginScreen";
import OTPVerificationScreen from "@/screens/OTPVerificationScreen";
import ExistingUserLoginScreen from "@/screens/ExistingUserLoginScreen";
import MobileOTPLoginScreen from "@/screens/MobileOTPLoginScreen";
import UsernamePasswordLoginScreen from "@/screens/UsernamePasswordLoginScreen";

export type AuthStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Login: undefined;
  OTPVerification: { phoneNumber: string };
  ExistingUserLogin: undefined;
  MobileOTPLogin: undefined;
  UsernamePasswordLogin: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

export default function AuthStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        animation: "fade",
      }}
    >
      <Stack.Screen name="Splash" component={SplashScreen} />
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="OTPVerification"
        component={OTPVerificationScreen}
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="ExistingUserLogin"
        component={ExistingUserLoginScreen}
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="MobileOTPLogin"
        component={MobileOTPLoginScreen}
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="UsernamePasswordLogin"
        component={UsernamePasswordLoginScreen}
        options={{ animation: "slide_from_right" }}
      />
    </Stack.Navigator>
  );
}

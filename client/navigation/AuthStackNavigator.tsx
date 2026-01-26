import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import SplashScreen from "@/screens/SplashScreen";
import OnboardingScreen from "@/screens/OnboardingScreen";
import LoginScreen from "@/screens/LoginScreen";
import OTPVerificationScreen from "@/screens/OTPVerificationScreen";
import ExistingUserLoginScreen from "@/screens/ExistingUserLoginScreen";
import MobileOTPLoginScreen from "@/screens/MobileOTPLoginScreen";
import UsernamePasswordLoginScreen from "@/screens/UsernamePasswordLoginScreen";
import InvestorSelectionScreen from "@/screens/InvestorSelectionScreen";
import ForgotPasswordScreen from "@/screens/ForgotPasswordScreen";

export type InvestorUser = {
  invid: number;
  invname: string;
};

export type AuthStackParamList = {
  Splash: undefined;
  Onboarding: undefined;
  Login: undefined;
  OTPVerification: { phoneNumber: string };
  ExistingUserLogin: undefined;
  MobileOTPLogin: undefined;
  UsernamePasswordLogin: undefined;
  ForgotPassword: undefined;
  InvestorSelection: { phoneNumber: string; otp: string; users: InvestorUser[] };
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
      <Stack.Screen
        name="ForgotPassword"
        component={ForgotPasswordScreen}
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="InvestorSelection"
        component={InvestorSelectionScreen}
        options={{ animation: "slide_from_right" }}
      />
    </Stack.Navigator>
  );
}

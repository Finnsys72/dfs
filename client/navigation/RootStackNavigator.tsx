import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import AuthStackNavigator from "@/navigation/AuthStackNavigator";
import ModalScreen from "@/screens/ModalScreen";
import NSEAuthorizationScreen from "@/screens/NSEAuthorizationScreen";
import ClientDetailsLandingScreen from "@/screens/ClientDetailsLandingScreen";
import NoAUMDashboardScreen from "@/screens/NoAUMDashboardScreen";
import MPINSetupScreen from "@/screens/MPINSetupScreen";
import MPINLockScreen from "@/screens/MPINLockScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { useAuth } from "@/contexts/AuthContext";

export type RootStackParamList = {
  Auth: undefined;
  ClientDetailsLanding: {
    hasPortfolio: boolean;
    clientData?: {
      invid?: number;
      invname?: string;
      invpan?: string;
      invemail?: string;
      invmobile?: string;
      invdob?: string;
      kycstat?: string;
      usr?: string;
      pwd?: string;
    };
  };
  MainTabs: undefined;
  NoAUMDashboard: undefined;
  Modal: undefined;
  MPINSetup: undefined;
  MPINLock: undefined;
  NSEAuthorization: {
    authUrl: string;
    productType: "PUR" | "RED" | "SWH_REG" | "XSIP_REG";
    productRefId: string;
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();
  const { isAuthenticated, isLoading, hasPortfolio, needsProfileSetup, user, isMpinLocked, needsMpinSetup } = useAuth();

  if (isLoading) {
    return null;
  }

  const getMainScreen = () => {
    if (!isAuthenticated) {
      return (
        <Stack.Screen
          name="Auth"
          component={AuthStackNavigator}
          options={{ headerShown: false }}
        />
      );
    }

    if (isMpinLocked) {
      return (
        <Stack.Screen
          name="MPINLock"
          component={MPINLockScreen}
          options={{ headerShown: false }}
        />
      );
    }

    if (needsProfileSetup) {
      return (
        <Stack.Screen
          name="ClientDetailsLanding"
          component={ClientDetailsLandingScreen}
          options={{ headerShown: false }}
          initialParams={{ 
            hasPortfolio, 
            clientData: user ? {
              invid: user.invid,
              invname: user.invname,
              invpan: user.invpan,
              invemail: user.invemail,
              invmobile: user.invmobile,
              invdob: user.invdob,
              kycstat: user.kycstat,
              usr: user.usr,
              pwd: user.pwd,
            } : undefined
          }}
        />
      );
    }

    if (needsMpinSetup) {
      return (
        <Stack.Screen
          name="MPINSetup"
          component={MPINSetupScreen}
          options={{ headerShown: false }}
        />
      );
    }

    if (hasPortfolio) {
      return (
        <Stack.Screen
          name="MainTabs"
          component={MainTabNavigator}
          options={{ headerShown: false }}
        />
      );
    }

    return (
      <Stack.Screen
        name="NoAUMDashboard"
        component={NoAUMDashboardScreen}
        options={{ headerShown: false }}
      />
    );
  };

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      {getMainScreen()}
      <Stack.Screen
        name="Modal"
        component={ModalScreen}
        options={{
          presentation: "modal",
          headerTitle: "Modal",
        }}
      />
      <Stack.Screen
        name="NSEAuthorization"
        component={NSEAuthorizationScreen}
        options={{
          presentation: "fullScreenModal",
          headerShown: false,
        }}
      />
    </Stack.Navigator>
  );
}

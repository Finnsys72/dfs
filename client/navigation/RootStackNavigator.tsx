import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import AuthStackNavigator from "@/navigation/AuthStackNavigator";
import ModalScreen from "@/screens/ModalScreen";
import NSEAuthorizationScreen from "@/screens/NSEAuthorizationScreen";
import ClientDetailsLandingScreen from "@/screens/ClientDetailsLandingScreen";
import NoAUMDashboardScreen from "@/screens/NoAUMDashboardScreen";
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
  NSEAuthorization: {
    authUrl: string;
    productType: "PUR" | "RED" | "SWH_REG" | "XSIP_REG";
    productRefId: string;
  };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();
  const { isAuthenticated, isLoading, hasPortfolio, needsProfileSetup, user } = useAuth();

  if (isLoading) {
    return null;
  }

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      {!isAuthenticated ? (
        <Stack.Screen
          name="Auth"
          component={AuthStackNavigator}
          options={{ headerShown: false }}
        />
      ) : needsProfileSetup ? (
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
      ) : hasPortfolio ? (
        <Stack.Screen
          name="MainTabs"
          component={MainTabNavigator}
          options={{ headerShown: false }}
        />
      ) : (
        <Stack.Screen
          name="NoAUMDashboard"
          component={NoAUMDashboardScreen}
          options={{ headerShown: false }}
        />
      )}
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

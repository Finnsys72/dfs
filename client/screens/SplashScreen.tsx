import React, { useEffect } from "react";
import { View, StyleSheet, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Spacing } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { AuthStackParamList } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "Splash">;
};

export default function SplashScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const colors = Colors.dark;

  useEffect(() => {
    const timer = setTimeout(() => {
      navigation.replace("Onboarding");
    }, 2500);

    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: "#FFFFFF",
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <View style={styles.content}>
        <Image
          source={require("../../attached_assets/company_logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <View style={styles.taglineContainer}>
          <ThemedText style={styles.complianceText}>
            AMFI Registered Mutual Fund Distributor
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
  },
  logo: {
    width: 280,
    height: 80,
  },
  taglineContainer: {
    marginTop: Spacing["3xl"],
    alignItems: "center",
  },
  complianceText: {
    fontSize: 12,
    color: "#848E9C",
    textAlign: "center",
  },
});

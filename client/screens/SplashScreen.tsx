import React, { useEffect } from "react";
import { View, StyleSheet, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors, Spacing } from "@/constants/theme";
import ThemedText from "@/components/ThemedText";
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
    }, 2000);

    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.backgroundRoot,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      <View style={styles.content}>
        <Image
          source={require("@assets/generated_images/financial_app_icon_design.png")}
          style={styles.logo}
          resizeMode="contain"
        />
        <ThemedText style={[styles.appName, { color: colors.primary }]}>
          WEALTHWISE
        </ThemedText>
        <ThemedText style={[styles.tagline, { color: colors.textSecondary }]}>
          Your Financial Advisory Partner
        </ThemedText>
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
  },
  logo: {
    width: 120,
    height: 120,
    marginBottom: Spacing.xl,
  },
  appName: {
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: 4,
    marginBottom: Spacing.sm,
  },
  tagline: {
    fontSize: 14,
    fontWeight: "400",
  },
});

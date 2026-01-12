import React, { useRef, useState } from "react";
import { View, StyleSheet, ActivityIndicator, Platform, Pressable } from "react-native";
import { WebView, WebViewNavigation } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp, CommonActions } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

type NSEAuthorizationRouteParams = {
  authUrl: string;
  productType: "PUR" | "RED" | "SWH_REG" | "XSIP_REG";
  productRefId: string;
};

export default function NSEAuthorizationScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<any>>();
  const route = useRoute<RouteProp<{ params: NSEAuthorizationRouteParams }, "params">>();
  const { theme } = useTheme();
  const webViewRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { authUrl } = route.params || { authUrl: "" };

  const handleNavigationStateChange = (navState: WebViewNavigation) => {
    if (navState.url.includes("authorization-complete") || 
        navState.url.includes("success") ||
        navState.url.includes("callback")) {
      navigateToOrderStatus();
    }
  };

  const navigateToOrderStatus = () => {
    navigation.navigate("MainTabs", {
      screen: "ReportsTab",
      params: {
        screen: "OrderStatus",
      },
    });
  };

  const handleClose = () => {
    navigateToOrderStatus();
  };

  if (Platform.OS === "web") {
    return (
      <ThemedView style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.webFallback}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + "20" }]}>
            <Feather name="external-link" size={48} color={theme.primary} />
          </View>
          <ThemedText style={[styles.webTitle, { color: theme.text }]}>
            Authorization Required
          </ThemedText>
          <ThemedText style={[styles.webSubtitle, { color: theme.textSecondary }]}>
            Please open the authorization link in a new browser tab to complete your transaction.
          </ThemedText>
          <Pressable
            style={[styles.openButton, { backgroundColor: theme.primary }]}
            onPress={() => {
              if (authUrl) {
                window.open(authUrl, "_blank");
              }
              navigateToOrderStatus();
            }}
          >
            <ThemedText style={[styles.buttonText, { color: theme.buttonText }]}>
              Open Authorization Link
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.cancelButton, { borderColor: theme.border }]}
            onPress={handleClose}
          >
            <ThemedText style={[styles.cancelText, { color: theme.textSecondary }]}>
              I'll do it later
            </ThemedText>
          </Pressable>
        </View>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm, backgroundColor: theme.cardBackground }]}>
        <Pressable
          onPress={handleClose}
          style={styles.closeButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Feather name="x" size={24} color={theme.text} />
        </Pressable>
        <ThemedText style={[styles.headerTitle, { color: theme.text }]}>
          Authorize Transaction
        </ThemedText>
        <View style={styles.placeholder} />
      </View>

      {loading ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading authorization page...
          </ThemedText>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorContainer}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.errorText, { color: theme.text }]}>
            Failed to load authorization page
          </ThemedText>
          <ThemedText style={[styles.errorSubtext, { color: theme.textSecondary }]}>
            {error}
          </ThemedText>
          <Pressable
            style={[styles.retryButton, { backgroundColor: theme.primary }]}
            onPress={() => {
              setError(null);
              setLoading(true);
              webViewRef.current?.reload();
            }}
          >
            <ThemedText style={[styles.buttonText, { color: theme.buttonText }]}>
              Retry
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <WebView
          ref={webViewRef}
          source={{ uri: authUrl }}
          style={styles.webView}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onNavigationStateChange={handleNavigationStateChange}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            setError(nativeEvent.description || "Unknown error occurred");
            setLoading(false);
          }}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          scalesPageToFit={true}
        />
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md, backgroundColor: theme.cardBackground }]}>
        <Pressable
          style={[styles.closeFooterButton, { borderColor: theme.border }]}
          onPress={handleClose}
        >
          <ThemedText style={[styles.closeFooterText, { color: theme.textSecondary }]}>
            Close and Check Order Status
          </ThemedText>
        </Pressable>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  closeButton: {
    padding: Spacing.xs,
  },
  headerTitle: {
    ...Typography.h4,
    fontWeight: "600",
  },
  placeholder: {
    width: 32,
  },
  webView: {
    flex: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.3)",
    zIndex: 10,
  },
  loadingText: {
    ...Typography.body,
    marginTop: Spacing.md,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
    gap: Spacing.md,
  },
  errorText: {
    ...Typography.h3,
    textAlign: "center",
  },
  errorSubtext: {
    ...Typography.body,
    textAlign: "center",
  },
  retryButton: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["2xl"],
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.lg,
  },
  buttonText: {
    ...Typography.body,
    fontWeight: "600",
  },
  footer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  closeFooterButton: {
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    alignItems: "center",
  },
  closeFooterText: {
    ...Typography.body,
  },
  webFallback: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
    gap: Spacing.lg,
  },
  iconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  webTitle: {
    ...Typography.h2,
    textAlign: "center",
  },
  webSubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
  openButton: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.lg,
  },
  cancelButton: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing["2xl"],
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  cancelText: {
    ...Typography.body,
  },
});

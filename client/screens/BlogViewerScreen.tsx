import React, { useState, useLayoutEffect } from "react";
import { View, StyleSheet, ActivityIndicator, Platform, Linking, Pressable } from "react-native";
import { useRoute, useNavigation } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius } from "@/constants/theme";
import type { MoneyMysteriesStackParamList } from "@/navigation/MoneyMysteriesStackNavigator";

type BlogViewerRoute = RouteProp<MoneyMysteriesStackParamList, "BlogViewer">;

export default function BlogViewerScreen() {
  const route = useRoute<BlogViewerRoute>();
  const navigation = useNavigation();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { url, title } = route.params;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const hasUrl = url && url.trim() !== '';

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: title.length > 30 ? title.substring(0, 30) + "..." : title,
      headerRight: () => hasUrl ? (
        <Pressable
          onPress={() => {
            if (Platform.OS === 'web') {
              window.open(url, '_blank');
            } else {
              Linking.openURL(url);
            }
          }}
          style={({ pressed }) => [styles.headerButton, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Feather name="external-link" size={20} color="#0A4D68" />
        </Pressable>
      ) : null,
    });
  }, [navigation, title, url, hasUrl]);

  if (!hasUrl) {
    return (
      <View style={[styles.webFallback, { backgroundColor: theme.backgroundRoot }]}>
        <View style={[styles.webCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="clock" size={48} color="#D97706" />
          <ThemedText style={[styles.webTitle, { color: theme.text }]}>Not yet Published</ThemedText>
          <ThemedText style={[styles.webSubtitle, { color: theme.textSecondary }]}>
            This article is coming soon. Please check back later.
          </ThemedText>
        </View>
      </View>
    );
  }

  if (Platform.OS === "web") {
    return (
      <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
        {loading ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={theme.primary} />
            <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>Loading article...</ThemedText>
          </View>
        ) : null}
        <iframe
          src={url}
          style={{ flex: 1, width: '100%', height: '100%', border: 'none' } as any}
          onLoad={() => setLoading(false)}
          onError={() => { setLoading(false); setError(true); }}
          title={title}
        />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.webFallback, { backgroundColor: theme.backgroundRoot }]}>
        <View style={[styles.webCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.webTitle, { color: theme.text }]}>Unable to load article</ThemedText>
          <Pressable
            style={[styles.openButton, { backgroundColor: theme.primary }]}
            onPress={() => Linking.openURL(url)}
          >
            <Feather name="external-link" size={16} color="#FFFFFF" />
            <ThemedText style={styles.openButtonText}>Open in Browser</ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      {loading ? (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>Loading article...</ThemedText>
        </View>
      ) : null}
      <WebView
        source={{ uri: url }}
        style={styles.webview}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setError(true);
        }}
        startInLoadingState={false}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        scalesPageToFit={true}
        injectedJavaScript={`
          var meta = document.querySelector('meta[name="viewport"]');
          if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'viewport';
            document.head.appendChild(meta);
          }
          meta.content = 'width=device-width, initial-scale=1, maximum-scale=3, user-scalable=yes';
          document.body.style.overflowX = 'hidden';
          document.body.style.maxWidth = '100vw';
          document.body.style.wordWrap = 'break-word';
          true;
        `}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  headerButton: {
    padding: 8,
  },
  webFallback: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  webCard: {
    alignItems: "center",
    padding: Spacing["3xl"],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.md,
    maxWidth: 400,
    width: "100%",
  },
  webTitle: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  webSubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  openButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    marginTop: Spacing.sm,
  },
  openButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 15,
  },
});

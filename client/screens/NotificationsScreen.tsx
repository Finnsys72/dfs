import React, { useState, useCallback } from "react";
import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

interface Notification {
  id?: string;
  addedon: string;
  title: string;
  body: string;
  isread: number | string;
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const { data: notifData, isLoading, refetch } = useQuery<{ success: boolean; notifications: Notification[] }>({
    queryKey: ["/api/notifications", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return { success: true, notifications: [] };
      const url = new URL("/api/notifications", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) return { success: true, notifications: [] };
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      if (diffMins < 60) {
        return `${diffMins} min${diffMins !== 1 ? "s" : ""} ago`;
      } else if (diffHours < 24) {
        return `${diffHours} hour${diffHours !== 1 ? "s" : ""} ago`;
      } else if (diffDays < 7) {
        return `${diffDays} day${diffDays !== 1 ? "s" : ""} ago`;
      } else {
        return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      }
    } catch {
      return dateStr;
    }
  };

  const notifications = notifData?.notifications?.slice(0, 3) || [];

  if (isLoading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>Loading notifications...</ThemedText>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Spacing.lg,
            paddingBottom: insets.bottom + Spacing.xl,
          },
        ]}
        showsVerticalScrollIndicator={true}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} />
        }
      >
        {notifications.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Feather name="bell-off" size={64} color={theme.textTertiary} />
            <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>No notifications</ThemedText>
            <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              You're all caught up! New notifications will appear here.
            </ThemedText>
          </View>
        ) : (
          <>
            <ThemedText style={[styles.headerText, { color: theme.textSecondary }]}>
              Latest Notifications
            </ThemedText>
            {notifications.map((notif, index) => {
              const isUnread = notif.isread === 0 || notif.isread === "0";
              return (
                <View
                  key={notif.id || index}
                  style={[
                    styles.notifCard,
                    {
                      backgroundColor: isUnread ? theme.primary + "08" : theme.cardBackground,
                      borderColor: isUnread ? theme.primary + "30" : theme.border,
                    },
                  ]}
                >
                  <View style={styles.notifHeader}>
                    <View style={styles.notifTitleRow}>
                      {isUnread ? (
                        <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} />
                      ) : null}
                      <ThemedText
                        style={[
                          styles.notifTitle,
                          { color: theme.text, fontWeight: isUnread ? "700" : "600" },
                        ]}
                        numberOfLines={2}
                      >
                        {notif.title}
                      </ThemedText>
                    </View>
                    <ThemedText style={[styles.notifTime, { color: theme.textTertiary }]}>
                      {formatDate(notif.addedon)}
                    </ThemedText>
                  </View>
                  <ThemedText
                    style={[styles.notifBody, { color: theme.textSecondary }]}
                    numberOfLines={3}
                  >
                    {notif.body}
                  </ThemedText>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  loadingText: {
    marginTop: Spacing.md,
    ...Typography.body,
  },
  headerText: {
    ...Typography.body,
    fontWeight: "500",
    marginBottom: Spacing.xs,
  },
  notifCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.sm,
  },
  notifHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  notifTitleRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  notifTitle: {
    ...Typography.body,
    flex: 1,
  },
  notifTime: {
    ...Typography.caption,
  },
  notifBody: {
    ...Typography.body,
    lineHeight: 22,
  },
  emptyState: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    alignItems: "center",
    gap: Spacing.md,
    marginTop: Spacing.xl,
  },
  emptyTitle: {
    ...Typography.h3,
    fontWeight: "600",
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
});

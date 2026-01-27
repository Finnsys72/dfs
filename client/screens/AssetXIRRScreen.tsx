import React from "react";
import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type XIRRResponse = {
  success: boolean;
  sinceInceptionCagr: string;
  assets: Record<string, string>;
};

export default function AssetXIRRScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();

  const { data, isLoading, isError } = useQuery<XIRRResponse>({
    queryKey: ['/api/xirr', user?.usr, selectedMemberId, groupId],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/xirr", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) {
          url.searchParams.set("group_id", String(groupId));
        }
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch XIRR");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 6 hours
  });

  const assets = data?.assets || {};
  const assetEntries = Object.entries(assets)
    .filter(([_, value]) => value && value.trim() !== "")
    .sort((a, b) => {
      const xirrA = parseFloat(a[1].replace("%", "")) || 0;
      const xirrB = parseFloat(b[1].replace("%", "")) || 0;
      return xirrB - xirrA; // Descending order
    });

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={styles.content}
    >
      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.errorContainer, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <ThemedText style={[styles.errorText, { color: theme.danger }]}>
            Unable to load data. Please try again.
          </ThemedText>
        </View>
      ) : (
        <View style={[styles.tableCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <View style={[styles.tableHeader, { borderBottomColor: theme.border }]}>
            <ThemedText style={[styles.headerLabel, { color: theme.text }]}>
              Asset Class
            </ThemedText>
            <ThemedText style={[styles.headerValue, { color: theme.text }]}>
              XIRR % p.a.
            </ThemedText>
          </View>

          {assetEntries.length > 0 ? (
            assetEntries.map(([assetName, xirrValue], index) => (
              <View 
                key={assetName}
                style={[
                  styles.tableRow,
                  index < assetEntries.length - 1 && { borderBottomColor: theme.border, borderBottomWidth: 1 }
                ]}
              >
                <ThemedText style={[styles.rowLabel, { color: theme.text }]}>
                  {assetName}
                </ThemedText>
                <ThemedText style={[styles.rowValue, { color: theme.primary }]}>
                  {xirrValue}
                </ThemedText>
              </View>
            ))
          ) : (
            <View style={styles.emptyRow}>
              <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
                No asset-wise XIRR data available
              </ThemedText>
            </View>
          )}

          <View style={[styles.totalRow, { borderTopColor: theme.border, backgroundColor: theme.backgroundSecondary }]}>
            <ThemedText style={[styles.totalLabel, { color: theme.text }]}>
              Overall XIRR
            </ThemedText>
            <ThemedText style={[styles.totalValue, { color: theme.success }]}>
              {data?.sinceInceptionCagr || "0%"}
            </ThemedText>
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.lg,
  },
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing["3xl"],
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
  },
  errorContainer: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  errorText: {
    fontSize: 14,
    textAlign: "center",
  },
  tableCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  tableHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderBottomWidth: 2,
  },
  headerLabel: {
    fontSize: 14,
    fontWeight: "600" as const,
    flex: 1,
  },
  headerValue: {
    fontSize: 14,
    fontWeight: "600" as const,
    textAlign: "right",
  },
  tableRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: Spacing.md,
  },
  rowLabel: {
    fontSize: 14,
    flex: 1,
  },
  rowValue: {
    fontSize: 14,
    fontWeight: "500" as const,
    textAlign: "right",
  },
  emptyRow: {
    padding: Spacing.lg,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 14,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderTopWidth: 2,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: "700" as const,
    flex: 1,
  },
  totalValue: {
    fontSize: 16,
    fontWeight: "700" as const,
    textAlign: "right",
  },
});

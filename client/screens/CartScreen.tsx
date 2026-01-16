import React, { useState, useCallback } from "react";
import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, Alert, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl, apiRequest } from "@/lib/query-client";

interface CartItem {
  id: string;
  adddate: string;
  src: string;
  inv_id: string;
  sub_txn_type: string;
  amc_code: string;
  amc_name: string;
  prod_code: string;
  prod_name: string;
  folio: string;
  reinv_flag: string;
  txn_amount: string;
  txn_units: string;
  all_units: string;
  tgt_prod_code: string;
  tgt_prod_name: string;
  tgt_reinv_flag: string;
  sip_st_date: string;
  sip_en_date: string;
  sip_freq: string;
  sip_day: string;
  sip_amt: string;
}

const TRANSACTION_TYPES: Record<string, { label: string; color: string; bgColor: string }> = {
  N: { label: "Purchase", color: "#0A4D68", bgColor: "#E6F4F9" },
  R: { label: "Redemption", color: "#F6465D", bgColor: "#FEECEF" },
  S: { label: "SIP", color: "#00C896", bgColor: "#E6FFF7" },
  W: { label: "Switch", color: "#8B5CF6", bgColor: "#F3E8FF" },
};

const SIP_FREQUENCY: Record<string, string> = {
  OM: "Monthly",
  OW: "Weekly",
  OQ: "Quarterly",
  OD: "Daily",
};

const REINV_FLAGS: Record<string, string> = {
  Y: "Reinvest",
  N: "Payout",
  Z: "Growth",
};

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { selectedMemberId, selectedMemberName, isGroupHead } = useFamily();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  // Determine the invid to use for cart operations
  // null = group head's own portfolio, 0 = consolidated, number = specific member
  const getInvid = (): string => {
    if (selectedMemberId === null) {
      // Group head's own portfolio - use their invid
      return user?.invid?.toString() || "";
    }
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      // Consolidated view - use 0
      return "0";
    }
    // Specific member
    return selectedMemberId.toString();
  };

  const invid = getInvid();

  const cartQueryUrl = (() => {
    if (!user?.usr || !user?.pwd) return null;
    const url = new URL("/api/cart", getApiUrl());
    url.searchParams.set("usr", user.usr);
    url.searchParams.set("pwd", user.pwd);
    if (invid) {
      url.searchParams.set("invid", invid);
    }
    return url.toString();
  })();

  const { data: cartData, isLoading, refetch } = useQuery<{ success: boolean; items: CartItem[] }>({
    queryKey: ["/api/cart", user?.usr, invid],
    queryFn: async () => {
      if (!cartQueryUrl) throw new Error("No cart URL");
      const response = await fetch(cartQueryUrl);
      if (!response.ok) throw new Error("Failed to fetch cart");
      return response.json();
    },
    enabled: !!cartQueryUrl,
  });

  const deleteMutation = useMutation({
    mutationFn: async (cartId: string) => {
      const url = new URL(`/api/cart/${cartId}`, getApiUrl());
      url.searchParams.set("usr", user?.usr || "");
      url.searchParams.set("pwd", user?.pwd || "");
      url.searchParams.set("invid", invid);
      return apiRequest("DELETE", url.toString());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cart"] });
    },
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const handleDelete = (item: CartItem) => {
    Alert.alert(
      "Remove Item",
      `Are you sure you want to remove "${item.prod_name}" from your cart?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => deleteMutation.mutate(item.id),
        },
      ]
    );
  };

  const formatCurrency = (amount: string | number) => {
    const num = typeof amount === "string" ? parseFloat(amount.replace(/,/g, "")) : amount;
    if (isNaN(num) || num === 0) return "-";
    return `₹${num.toLocaleString("en-IN")}`;
  };

  const items = cartData?.items || [];

  const totalLumpsum = items
    .filter((item) => item.sub_txn_type === "N")
    .reduce((sum, item) => sum + (parseFloat(item.txn_amount.replace(/,/g, "")) || 0), 0);

  const totalSIP = items
    .filter((item) => item.sub_txn_type === "S")
    .reduce((sum, item) => sum + (parseFloat(item.sip_amt.replace(/,/g, "")) || 0), 0);

  const renderTransactionDetails = (item: CartItem) => {
    const type = item.sub_txn_type;

    switch (type) {
      case "N":
        return (
          <View style={styles.detailsContainer}>
            <View style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Amount</ThemedText>
              <ThemedText style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(item.txn_amount)}</ThemedText>
            </View>
            {item.reinv_flag ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Option</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{REINV_FLAGS[item.reinv_flag] || item.reinv_flag}</ThemedText>
              </View>
            ) : null}
          </View>
        );

      case "R":
        return (
          <View style={styles.detailsContainer}>
            {item.folio ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Folio</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.folio}</ThemedText>
              </View>
            ) : null}
            {item.all_units === "Y" ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Redeem</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.danger }]}>All Units</ThemedText>
              </View>
            ) : item.txn_units ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Units</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.txn_units}</ThemedText>
              </View>
            ) : null}
          </View>
        );

      case "S":
        return (
          <View style={styles.detailsContainer}>
            <View style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>SIP Amount</ThemedText>
              <ThemedText style={[styles.detailValue, { color: theme.text }]}>{formatCurrency(item.sip_amt)}</ThemedText>
            </View>
            {item.sip_freq ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Frequency</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{SIP_FREQUENCY[item.sip_freq] || item.sip_freq}</ThemedText>
              </View>
            ) : null}
            {item.sip_day ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>SIP Day</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.sip_day}</ThemedText>
              </View>
            ) : null}
            {item.sip_st_date ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Start Date</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.sip_st_date}</ThemedText>
              </View>
            ) : null}
            {item.sip_en_date ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>End Date</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.sip_en_date}</ThemedText>
              </View>
            ) : null}
          </View>
        );

      case "W":
        return (
          <View style={styles.detailsContainer}>
            {item.folio ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Folio</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.text }]}>{item.folio}</ThemedText>
              </View>
            ) : null}
            <View style={styles.detailRow}>
              <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>To Scheme</ThemedText>
              <ThemedText style={[styles.detailValue, { color: theme.text }]} numberOfLines={2}>{item.tgt_prod_name || "-"}</ThemedText>
            </View>
            {item.all_units === "Y" ? (
              <View style={styles.detailRow}>
                <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>Switch</ThemedText>
                <ThemedText style={[styles.detailValue, { color: theme.primary }]}>All Units</ThemedText>
              </View>
            ) : null}
          </View>
        );

      default:
        return null;
    }
  };

  const renderCartItem = (item: CartItem) => {
    const txnType = TRANSACTION_TYPES[item.sub_txn_type] || { label: item.sub_txn_type, color: theme.text, bgColor: theme.backgroundSecondary };

    return (
      <View key={item.id} style={[styles.cartCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.cardHeader}>
          <View style={styles.amcInfo}>
            <ThemedText style={[styles.amcName, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.amc_name}
            </ThemedText>
            <ThemedText style={[styles.schemeName, { color: theme.text }]} numberOfLines={2}>
              {item.prod_name}
            </ThemedText>
          </View>
          <View style={[styles.badge, { backgroundColor: txnType.bgColor }]}>
            <ThemedText style={[styles.badgeText, { color: txnType.color }]}>{txnType.label}</ThemedText>
          </View>
        </View>

        {renderTransactionDetails(item)}

        <View style={styles.cardActions}>
          <ThemedText style={[styles.addedDate, { color: theme.textTertiary }]}>
            Added: {item.adddate}
          </ThemedText>
          <View style={styles.actionButtons}>
            <Pressable
              style={({ pressed }) => [styles.deleteButton, { backgroundColor: theme.danger + "15", opacity: pressed ? 0.7 : 1 }]}
              onPress={() => handleDelete(item)}
            >
              <Feather name="trash-2" size={18} color={theme.danger} />
              <ThemedText style={[styles.deleteButtonText, { color: theme.danger }]}>Remove</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  // Cart is not available for consolidated/group view
  const isConsolidatedView = selectedMemberId === 0 || selectedMemberId === "0";

  if (isConsolidatedView) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot }]}>
        <Feather name="users" size={64} color={theme.textTertiary} />
        <ThemedText style={[styles.emptyTitle, { color: theme.text, marginTop: Spacing.lg }]}>
          Cart not available
        </ThemedText>
        <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary, paddingHorizontal: Spacing.xl }]}>
          Please select an individual family member from the dashboard to view and manage their cart.
        </ThemedText>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[styles.container, styles.centered, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>Loading cart...</ThemedText>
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
            paddingBottom: insets.bottom + Spacing.xl + 120,
          },
        ]}
        showsVerticalScrollIndicator={true}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} />
        }
      >
        {isGroupHead ? (
          <View style={[styles.memberBanner, { backgroundColor: theme.primary + "10", borderColor: theme.primary + "30" }]}>
            <Feather name="user" size={16} color={theme.primary} />
            <ThemedText style={[styles.memberBannerText, { color: theme.primary }]}>
              Showing cart for: {selectedMemberName}
            </ThemedText>
          </View>
        ) : null}

        {items.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <Feather name="shopping-cart" size={64} color={theme.textTertiary} />
            <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>Your cart is empty</ThemedText>
            <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
              Add mutual fund transactions to your cart and they will appear here.
            </ThemedText>
          </View>
        ) : (
          <>
            <View style={styles.headerRow}>
              <ThemedText style={[styles.itemCount, { color: theme.textSecondary }]}>
                {items.length} item{items.length !== 1 ? "s" : ""} in cart
              </ThemedText>
            </View>
            {items.map(renderCartItem)}
          </>
        )}
      </ScrollView>

      {items.length > 0 ? (
        <View style={[styles.footer, { backgroundColor: theme.cardBackground, borderTopColor: theme.border, paddingBottom: insets.bottom + Spacing.md }]}>
          <View style={styles.summaryRow}>
            {totalLumpsum > 0 ? (
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>Lumpsum</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(totalLumpsum)}</ThemedText>
              </View>
            ) : null}
            {totalSIP > 0 ? (
              <View style={styles.summaryItem}>
                <ThemedText style={[styles.summaryLabel, { color: theme.textSecondary }]}>SIP/Month</ThemedText>
                <ThemedText style={[styles.summaryValue, { color: theme.text }]}>{formatCurrency(totalSIP)}</ThemedText>
              </View>
            ) : null}
          </View>
          <Pressable
            style={({ pressed }) => [styles.executeButton, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
          >
            <ThemedText style={styles.executeButtonText}>Execute Cart</ThemedText>
            <Feather name="arrow-right" size={20} color="#fff" />
          </Pressable>
        </View>
      ) : null}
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
  memberBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  memberBannerText: {
    ...Typography.body,
    fontWeight: "600",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  itemCount: {
    ...Typography.body,
    fontWeight: "500",
  },
  cartCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: Spacing.md,
  },
  amcInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  amcName: {
    ...Typography.caption,
  },
  schemeName: {
    ...Typography.body,
    fontWeight: "600",
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  detailsContainer: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  detailLabel: {
    ...Typography.caption,
    flex: 1,
  },
  detailValue: {
    ...Typography.body,
    fontWeight: "500",
    flex: 2,
    textAlign: "right",
  },
  cardActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  addedDate: {
    ...Typography.caption,
  },
  actionButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
  },
  deleteButtonText: {
    fontSize: 13,
    fontWeight: "600",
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
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: Spacing.lg,
    borderTopWidth: 1,
    gap: Spacing.md,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  summaryItem: {
    alignItems: "center",
  },
  summaryLabel: {
    ...Typography.caption,
  },
  summaryValue: {
    ...Typography.h4,
    fontWeight: "700",
  },
  executeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  executeButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 16,
  },
});

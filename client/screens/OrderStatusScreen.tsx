import React, { useState, useCallback } from "react";
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

type OrderStatus = "pending" | "authorized" | "processed" | "rejected" | "cancelled";

interface Order {
  id: string;
  orderType: "PUR" | "RED" | "SWH_REG" | "XSIP_REG";
  schemeName: string;
  amount: number;
  units?: number;
  status: OrderStatus;
  orderDate: string;
  folioNo?: string;
  investorName: string;
  transactionId?: string;
}

const ORDER_TYPE_LABELS: Record<string, string> = {
  PUR: "Lumpsum",
  RED: "Redemption",
  SWH_REG: "Switch",
  XSIP_REG: "SIP",
};

const STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; icon: keyof typeof Feather.glyphMap }> = {
  pending: { label: "Pending Authorization", color: "#F59E0B", icon: "clock" },
  authorized: { label: "Authorized", color: "#0ECB81", icon: "check-circle" },
  processed: { label: "Processed", color: "#0ECB81", icon: "check" },
  rejected: { label: "Rejected", color: "#F6465D", icon: "x-circle" },
  cancelled: { label: "Cancelled", color: "#848E9C", icon: "slash" },
};

function OrderCard({ order }: { order: Order }) {
  const { theme } = useTheme();
  const statusConfig = STATUS_CONFIG[order.status];
  const orderTypeLabel = ORDER_TYPE_LABELS[order.orderType] || order.orderType;

  const formatAmount = (amount: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <Pressable
      style={({ pressed }) => [
        styles.orderCard,
        { backgroundColor: theme.cardBackground, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={styles.orderHeader}>
        <View style={[styles.orderTypeBadge, { backgroundColor: theme.primary + "20" }]}>
          <ThemedText style={[styles.orderTypeText, { color: theme.primary }]}>
            {orderTypeLabel}
          </ThemedText>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusConfig.color + "20" }]}>
          <Feather name={statusConfig.icon} size={12} color={statusConfig.color} />
          <ThemedText style={[styles.statusText, { color: statusConfig.color }]}>
            {statusConfig.label}
          </ThemedText>
        </View>
      </View>

      <ThemedText style={styles.schemeName} numberOfLines={2}>
        {order.schemeName}
      </ThemedText>

      <View style={styles.orderDetails}>
        <View style={styles.detailRow}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Investor
          </ThemedText>
          <ThemedText style={styles.detailValue}>{order.investorName}</ThemedText>
        </View>

        <View style={styles.detailRow}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Amount
          </ThemedText>
          <ThemedText style={[styles.detailValue, styles.amountText]}>
            {formatAmount(order.amount)}
          </ThemedText>
        </View>

        {order.units ? (
          <View style={styles.detailRow}>
            <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
              Units
            </ThemedText>
            <ThemedText style={styles.detailValue}>{order.units.toFixed(4)}</ThemedText>
          </View>
        ) : null}

        {order.folioNo ? (
          <View style={styles.detailRow}>
            <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
              Folio No
            </ThemedText>
            <ThemedText style={styles.detailValue}>{order.folioNo}</ThemedText>
          </View>
        ) : null}

        <View style={styles.detailRow}>
          <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
            Order Date
          </ThemedText>
          <ThemedText style={[styles.detailValue, { color: theme.textSecondary }]}>
            {formatDate(order.orderDate)}
          </ThemedText>
        </View>

        {order.transactionId ? (
          <View style={styles.detailRow}>
            <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
              Txn ID
            </ThemedText>
            <ThemedText style={[styles.detailValue, { color: theme.textTertiary }]}>
              {order.transactionId}
            </ThemedText>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

function EmptyState() {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="file-text" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
        No Orders Found
      </ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        Your transaction orders will appear here once you place them from the cart.
      </ThemedText>
    </View>
  );
}

function FilterTab({ 
  label, 
  isActive, 
  onPress 
}: { 
  label: string; 
  isActive: boolean; 
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.filterTab,
        {
          backgroundColor: isActive ? theme.primary : theme.backgroundSecondary,
          borderColor: isActive ? theme.primary : theme.border,
        },
      ]}
    >
      <ThemedText
        style={[
          styles.filterTabText,
          { color: isActive ? theme.buttonText : theme.textSecondary },
        ]}
      >
        {label}
      </ThemedText>
    </Pressable>
  );
}

export default function OrderStatusScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const [activeFilter, setActiveFilter] = useState<"all" | OrderStatus>("all");

  const { data: orders = [], isLoading, refetch, isRefetching } = useQuery<Order[]>({
    queryKey: ["/api/orders"],
  });

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const filteredOrders = activeFilter === "all" 
    ? orders 
    : orders.filter(order => order.status === activeFilter);

  const filters: Array<{ key: "all" | OrderStatus; label: string }> = [
    { key: "all", label: "All" },
    { key: "pending", label: "Pending" },
    { key: "authorized", label: "Authorized" },
    { key: "processed", label: "Processed" },
    { key: "rejected", label: "Rejected" },
  ];

  const renderItem = useCallback(
    ({ item }: { item: Order }) => <OrderCard order={item} />,
    []
  );

  const keyExtractor = useCallback((item: Order) => item.id, []);

  if (isLoading) {
    return (
      <ThemedView style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.filterContainer, { paddingTop: headerHeight + Spacing.md }]}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filters}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.filterList}
          renderItem={({ item }) => (
            <FilterTab
              label={item.label}
              isActive={activeFilter === item.key}
              onPress={() => setActiveFilter(item.key)}
            />
          )}
        />
      </View>

      <FlatList
        data={filteredOrders}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: tabBarHeight + Spacing.xl },
          filteredOrders.length === 0 && styles.emptyContainer,
        ]}
        ListEmptyComponent={<EmptyState />}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={theme.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </ThemedView>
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
  filterContainer: {
    paddingVertical: Spacing.md,
  },
  filterList: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  filterTab: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterTabText: {
    ...Typography.small,
    fontWeight: "500",
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
  },
  orderCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.md,
  },
  orderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  orderTypeBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  orderTypeText: {
    ...Typography.caption,
    fontWeight: "600",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  statusText: {
    ...Typography.caption,
    fontWeight: "500",
  },
  schemeName: {
    ...Typography.h4,
    fontWeight: "600",
  },
  orderDetails: {
    gap: Spacing.xs,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailLabel: {
    ...Typography.small,
  },
  detailValue: {
    ...Typography.small,
    fontWeight: "500",
  },
  amountText: {
    fontWeight: "700",
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: Spacing["3xl"],
  },
  emptyIconContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  emptyTitle: {
    ...Typography.h3,
    marginBottom: Spacing.sm,
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
  },
});

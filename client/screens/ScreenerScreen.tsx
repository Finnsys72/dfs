import { View, FlatList, StyleSheet, TextInput, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useState, useRef } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

type ProductType = "mutual_funds" | "sif" | "aif" | "pms" | "stocks" | "fds";

const PRODUCT_TYPES: { id: ProductType; label: string; available: boolean }[] = [
  { id: "mutual_funds", label: "Mutual Funds", available: true },
  { id: "sif", label: "SIF", available: false },
  { id: "aif", label: "AIF", available: false },
  { id: "pms", label: "PMS", available: false },
  { id: "stocks", label: "Stocks", available: false },
  { id: "fds", label: "FDs", available: false },
];

function EmptyState() {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="search" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
        Search for Funds
      </ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        Use the search bar above to find mutual funds by name, category, or AMC.
      </ThemedText>
    </View>
  );
}

function ComingSoonState({ productLabel }: { productLabel: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={[styles.emptyIconContainer, { backgroundColor: theme.backgroundSecondary }]}>
        <Feather name="clock" size={48} color={theme.textTertiary} />
      </View>
      <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
        {productLabel} Coming Soon
      </ThemedText>
      <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
        We're working on bringing you {productLabel}. Stay tuned for updates!
      </ThemedText>
    </View>
  );
}

export default function ScreenerScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<ProductType>("mutual_funds");
  const inputRef = useRef<TextInput>(null);

  const selectedProductInfo = PRODUCT_TYPES.find(p => p.id === selectedProduct);

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.productFilterContainer, { borderBottomColor: theme.border }]}>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.productFilterContent}
        >
          {PRODUCT_TYPES.map((product) => {
            const isSelected = selectedProduct === product.id;
            return (
              <Pressable
                key={product.id}
                onPress={() => setSelectedProduct(product.id)}
                style={[
                  styles.productChip,
                  {
                    backgroundColor: isSelected ? theme.primary : "transparent",
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
                testID={`chip-${product.id}`}
              >
                <ThemedText
                  style={[
                    styles.productChipText,
                    {
                      color: isSelected ? "#FFFFFF" : theme.textSecondary,
                      fontWeight: isSelected ? "600" : "400",
                    },
                  ]}
                >
                  {product.label}
                </ThemedText>
                {!product.available ? (
                  <View style={[styles.comingSoonBadge, { backgroundColor: theme.warning }]}>
                    <ThemedText style={styles.comingSoonText}>Soon</ThemedText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {selectedProductInfo?.available ? (
          <>
            <View style={styles.searchContainer}>
              <View style={[styles.searchBox, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
                <Feather name="search" size={20} color={theme.textSecondary} />
                <TextInput
                  ref={inputRef}
                  style={[styles.searchInput, { color: theme.text }]}
                  placeholder="Search schemes..."
                  placeholderTextColor={theme.textTertiary}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  returnKeyType="search"
                  testID="input-search"
                />
                {searchQuery.length > 0 ? (
                  <Pressable onPress={() => setSearchQuery("")} testID="button-clear-search">
                    <Feather name="x" size={20} color={theme.textSecondary} />
                  </Pressable>
                ) : null}
              </View>
              <Pressable 
                style={[styles.filterButton, { backgroundColor: theme.primary }]}
                testID="button-filter"
              >
                <Feather name="sliders" size={20} color={theme.buttonText} />
              </Pressable>
            </View>

            <View style={styles.emptyContainer}>
              <EmptyState />
            </View>
          </>
        ) : (
          <View style={styles.emptyContainer}>
            <ComingSoonState productLabel={selectedProductInfo?.label || ""} />
          </View>
        )}
      </KeyboardAwareScrollViewCompat>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  productFilterContainer: {
    borderBottomWidth: 1,
    paddingVertical: Spacing.sm,
  },
  productFilterContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  productChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1.5,
    gap: Spacing.xs,
  },
  productChipText: {
    ...Typography.body,
    fontSize: 14,
  },
  comingSoonBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  comingSoonText: {
    fontSize: 9,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  scrollView: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    height: Spacing.inputHeight,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    ...Typography.body,
  },
  filterButton: {
    width: Spacing.inputHeight,
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    paddingTop: Spacing["5xl"],
  },
  emptyState: {
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    ...Typography.h3,
    fontWeight: "600",
    textAlign: "center",
  },
  emptySubtitle: {
    ...Typography.body,
    textAlign: "center",
    lineHeight: 22,
  },
});

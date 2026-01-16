import { View, StyleSheet, TextInput, Pressable, ScrollView, Modal, TouchableWithoutFeedback } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useState, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { getApiUrl } from "@/lib/query-client";

type ProductType = "mutual_funds" | "sif" | "aif" | "pms" | "fds";
type FundStyle = "all" | "active" | "passive";
type ViewType = "short_term" | "long_term" | "risk_reward" | "expense_ratio";

const VIEW_TYPES: { id: ViewType; label: string }[] = [
  { id: "short_term", label: "Short Term Returns" },
  { id: "long_term", label: "Long Term Returns" },
  { id: "risk_reward", label: "Risk-Reward Ratios" },
  { id: "expense_ratio", label: "Expense Ratio" },
];

const PRODUCT_TYPES: { id: ProductType; label: string; available: boolean }[] = [
  { id: "mutual_funds", label: "Mutual Funds", available: true },
  { id: "sif", label: "SIF", available: false },
  { id: "aif", label: "AIF", available: false },
  { id: "pms", label: "PMS", available: false },
  { id: "fds", label: "FDs", available: false },
];

const FUND_STYLES: { id: FundStyle; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "passive", label: "Passive" },
];

interface DropdownOption {
  id: string;
  label: string;
}

function FilterDropdown({ 
  label, 
  value, 
  options, 
  onSelect,
  testID,
}: { 
  label: string; 
  value: string; 
  options: DropdownOption[]; 
  onSelect: (id: string) => void;
  testID?: string;
}) {
  const { theme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  
  const selectedOption = options.find(o => o.id === value);

  return (
    <View style={styles.filterDropdownWrapper}>
      <ThemedText style={[styles.filterLabel, { color: theme.textSecondary }]}>{label}</ThemedText>
      <Pressable
        onPress={() => setIsOpen(true)}
        style={[styles.filterDropdown, { borderColor: theme.border, backgroundColor: theme.inputBackground }]}
        testID={testID}
      >
        <ThemedText 
          style={[styles.filterDropdownText, { color: theme.text }]}
          numberOfLines={1}
        >
          {selectedOption?.label || "Select"}
        </ThemedText>
        <Feather name="chevron-down" size={16} color={theme.textSecondary} />
      </Pressable>
      
      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <TouchableWithoutFeedback onPress={() => setIsOpen(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={[styles.modalContent, { backgroundColor: theme.cardBackground }]}>
                <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText style={[styles.modalTitle, { color: theme.text }]}>{label}</ThemedText>
                  <Pressable onPress={() => setIsOpen(false)}>
                    <Feather name="x" size={24} color={theme.text} />
                  </Pressable>
                </View>
                <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
                  {options.map((option) => {
                    const isSelected = option.id === value;
                    return (
                      <Pressable
                        key={option.id}
                        onPress={() => {
                          onSelect(option.id);
                          setIsOpen(false);
                        }}
                        style={[
                          styles.modalOption,
                          { borderBottomColor: theme.border },
                          isSelected && { backgroundColor: theme.primaryLight },
                        ]}
                      >
                        <ThemedText 
                          style={[
                            styles.modalOptionText, 
                            { color: isSelected ? theme.primary : theme.text },
                            isSelected && { fontWeight: "600" },
                          ]}
                        >
                          {option.label}
                        </ThemedText>
                        {isSelected ? (
                          <Feather name="check" size={20} color={theme.primary} />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
}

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
        Use the filters above to discover mutual funds by AMC, category, or investment style.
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
  const [selectedAmc, setSelectedAmc] = useState("all");
  const [selectedAssetType, setSelectedAssetType] = useState("1"); // Default to Equity
  const [selectedSubAssetType, setSelectedSubAssetType] = useState("trending");
  const [selectedFundStyle, setSelectedFundStyle] = useState<FundStyle>("active");
  const [selectedViewType, setSelectedViewType] = useState<ViewType>("short_term");
  const inputRef = useRef<TextInput>(null);

  const selectedProductInfo = PRODUCT_TYPES.find(p => p.id === selectedProduct);

  // Fetch AMC master data
  const { data: amcData } = useQuery<{ success: boolean; data: { id: number; amcName: string; finnsysAmcId: string }[] }>({
    queryKey: ["/api/master/amc"],
    queryFn: async () => {
      const url = new URL("/api/master/amc", getApiUrl());
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, data: [] };
      return response.json();
    },
    staleTime: 60 * 60 * 1000, // 1 hour
  });

  // Fetch Asset Type master data
  const { data: assetTypeData } = useQuery<{ success: boolean; data: { id: number; assetTypeId: string; assetTypeName: string }[] }>({
    queryKey: ["/api/master/asset-types"],
    queryFn: async () => {
      const url = new URL("/api/master/asset-types", getApiUrl());
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, data: [] };
      return response.json();
    },
    staleTime: 60 * 60 * 1000,
  });

  // Fetch Sub Asset Type master data (filtered by selected asset type)
  const { data: subAssetTypeData } = useQuery<{ success: boolean; data: { id: number; subAssetId: string; subAssetName: string; assetTypeId: string }[] }>({
    queryKey: ["/api/master/sub-asset-types", selectedAssetType],
    queryFn: async () => {
      const url = new URL("/api/master/sub-asset-types", getApiUrl());
      if (selectedAssetType !== "all") {
        url.searchParams.set("assetTypeId", selectedAssetType);
      }
      const response = await fetch(url.toString());
      if (!response.ok) return { success: false, data: [] };
      return response.json();
    },
    staleTime: 60 * 60 * 1000,
  });

  // Build filter options
  const amcOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [{ id: "all", label: "All AMCs" }];
    if (amcData?.data) {
      amcData.data.forEach(amc => {
        options.push({ id: amc.finnsysAmcId, label: amc.amcName });
      });
    }
    return options;
  }, [amcData]);

  const assetTypeOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [];
    if (assetTypeData?.data) {
      assetTypeData.data.forEach(at => {
        options.push({ id: at.assetTypeId, label: at.assetTypeName });
      });
    }
    return options;
  }, [assetTypeData]);

  const subAssetTypeOptions: DropdownOption[] = useMemo(() => {
    const options: DropdownOption[] = [
      { id: "trending", label: "Trending" },
      { id: "all", label: "All Categories" },
    ];
    if (subAssetTypeData?.data) {
      subAssetTypeData.data.forEach(sat => {
        options.push({ id: sat.subAssetId, label: sat.subAssetName });
      });
    }
    return options;
  }, [subAssetTypeData]);

  const fundStyleOptions: DropdownOption[] = FUND_STYLES.map(fs => ({
    id: fs.id,
    label: fs.label,
  }));

  // Reset sub-asset type when asset type changes
  const handleAssetTypeChange = (id: string) => {
    setSelectedAssetType(id);
    setSelectedSubAssetType("trending");
  };

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: tabBarHeight + Spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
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
        </View>

        <View style={styles.productFilterContainer}>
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
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {selectedProductInfo?.available ? (
          <>
            <View style={styles.filtersContainer}>
              <View style={styles.filterRow}>
                <FilterDropdown
                  label="AMC"
                  value={selectedAmc}
                  options={amcOptions}
                  onSelect={setSelectedAmc}
                  testID="dropdown-amc"
                />
                <FilterDropdown
                  label="Asset Type"
                  value={selectedAssetType}
                  options={assetTypeOptions}
                  onSelect={handleAssetTypeChange}
                  testID="dropdown-asset-type"
                />
              </View>
              <View style={styles.filterRow}>
                <FilterDropdown
                  label="Category"
                  value={selectedSubAssetType}
                  options={subAssetTypeOptions}
                  onSelect={setSelectedSubAssetType}
                  testID="dropdown-sub-asset-type"
                />
                <FilterDropdown
                  label="Fund Style"
                  value={selectedFundStyle}
                  options={fundStyleOptions}
                  onSelect={(id) => setSelectedFundStyle(id as FundStyle)}
                  testID="dropdown-fund-style"
                />
              </View>
            </View>

            <View style={styles.viewTypeContainer}>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.viewTypeContent}
              >
                {VIEW_TYPES.map((viewType) => {
                  const isSelected = selectedViewType === viewType.id;
                  return (
                    <Pressable
                      key={viewType.id}
                      onPress={() => setSelectedViewType(viewType.id)}
                      style={[
                        styles.viewTypeChip,
                        {
                          backgroundColor: isSelected ? theme.primary : "transparent",
                          borderColor: isSelected ? theme.primary : theme.border,
                        },
                      ]}
                      testID={`chip-view-${viewType.id}`}
                    >
                      <ThemedText
                        style={[
                          styles.viewTypeChipText,
                          {
                            color: isSelected ? "#FFFFFF" : theme.textSecondary,
                            fontWeight: isSelected ? "600" : "400",
                          },
                        ]}
                      >
                        {viewType.label}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>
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
  viewTypeContainer: {
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  viewTypeContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
  },
  viewTypeChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  viewTypeChipText: {
    fontSize: 13,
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
  filtersContainer: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    paddingTop: Spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  filterDropdownWrapper: {
    flex: 1,
    gap: Spacing.xs,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  filterDropdown: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    height: 44,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  filterDropdownText: {
    flex: 1,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    maxHeight: "70%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
  },
  modalScroll: {
    paddingBottom: Spacing.xl,
  },
  modalOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalOptionText: {
    fontSize: 16,
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    paddingTop: Spacing["3xl"],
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

import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";

interface MenuItemProps {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  danger?: boolean;
}

function MenuItem({ icon, title, subtitle, onPress, danger }: MenuItemProps) {
  const { theme } = useTheme();
  const textColor = danger ? theme.danger : theme.text;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.menuIconContainer, { backgroundColor: danger ? theme.danger + "20" : theme.backgroundSecondary }]}>
        <Feather name={icon} size={20} color={danger ? theme.danger : theme.primary} />
      </View>
      <View style={styles.menuContent}>
        <ThemedText style={[styles.menuTitle, { color: textColor }]}>{title}</ThemedText>
        {subtitle ? (
          <ThemedText style={[styles.menuSubtitle, { color: theme.textSecondary }]}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      <Feather name="chevron-right" size={20} color={theme.textTertiary} />
    </Pressable>
  );
}

function MenuSection({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={styles.menuSection}>
      <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </ThemedText>
      <View style={[styles.menuCard, { backgroundColor: theme.cardBackground }]}>
        {children}
      </View>
    </View>
  );
}

function DetailRow({ label, value }: { label: string; value?: string }) {
  const { theme } = useTheme();
  const displayValue = value && value !== "-" ? value : "---";
  
  return (
    <View style={styles.detailRow}>
      <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>
        {label}
      </ThemedText>
      <ThemedText style={[styles.detailValue, { color: theme.text }]}>
        {displayValue}
      </ThemedText>
    </View>
  );
}

function maskPAN(pan?: string): string {
  if (!pan || pan === "-" || pan.length < 10) return "---";
  return `${pan.slice(0, 4)}****${pan.slice(-2)}`;
}

export default function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const { data: homeData, isLoading: isLoadingHome } = useQuery({
    queryKey: ['/api/investor/home', user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/investor/home", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch investor details");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 300000,
  });

  const handleLogout = async () => {
    await logout();
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const nseDetails = homeData?.nseDetails || {};

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.xl,
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <View style={[styles.profileCard, { backgroundColor: theme.cardBackground }]}>
        <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
          <ThemedText style={{ color: theme.buttonText, fontSize: 24, fontWeight: '700' }}>
            {user?.invname ? getInitials(user.invname) : 'U'}
          </ThemedText>
        </View>
        <View style={styles.profileInfo}>
          <ThemedText style={[styles.profileName, { color: theme.text }]}>
            {user?.invname || 'Guest User'}
          </ThemedText>
          <ThemedText style={[styles.profileEmail, { color: theme.textSecondary }]}>
            {user?.invemail || user?.usr || 'Sign in to access your account'}
          </ThemedText>
        </View>
      </View>

      <View style={styles.menuSection}>
        <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
          KEY DETAILS
        </ThemedText>
        <View style={[styles.detailsCard, { backgroundColor: theme.cardBackground }]}>
          <DetailRow label="Full Name" value={user?.invname} />
          <DetailRow label="PAN" value={maskPAN(user?.invpan)} />
          <DetailRow label="Mobile" value={user?.invmobile} />
          <DetailRow label="Email" value={user?.invemail} />
          <DetailRow label="Date of Birth" value={user?.invdob} />
          <DetailRow label="KYC Status" value={user?.kycstat} />
        </View>
      </View>

      <View style={styles.menuSection}>
        <Pressable
          style={styles.collapsibleHeader}
          onPress={() => setShowMoreDetails(!showMoreDetails)}
        >
          <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary, marginBottom: 0 }]}>
            MORE DETAILS
          </ThemedText>
          <Feather 
            name={showMoreDetails ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={theme.textSecondary} 
          />
        </Pressable>
        
        {showMoreDetails ? (
          <View style={[styles.detailsCard, { backgroundColor: theme.cardBackground, marginTop: Spacing.sm }]}>
            {isLoadingHome ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator color={theme.primary} />
                <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
                  Loading details...
                </ThemedText>
              </View>
            ) : (
              <>
                <DetailRow label="IIN Number" value={nseDetails.iin || nseDetails.iinno} />
                <DetailRow label="Holding Mode" value={nseDetails.holdingmode || nseDetails.holding_mode} />
                <DetailRow label="Tax Status" value={nseDetails.taxstatus || nseDetails.tax_status} />
                <DetailRow label="Occupation" value={nseDetails.occupation} />
                <DetailRow label="Address" value={nseDetails.address || nseDetails.addr1} />
                <DetailRow label="City" value={nseDetails.city} />
                <DetailRow label="State" value={nseDetails.state} />
                <DetailRow label="Pincode" value={nseDetails.pincode} />
                <DetailRow label="Nominee Name" value={nseDetails.nominee || nseDetails.nomineename} />
                <DetailRow label="Guardian Name" value={nseDetails.guardian || nseDetails.guardianname} />
              </>
            )}
          </View>
        ) : null}
      </View>

      <MenuSection title="Account">
        <MenuItem icon="user" title="Profile" subtitle="View and edit your details" />
        <MenuItem icon="users" title="Family Members" subtitle="Manage linked accounts" />
        <MenuItem icon="credit-card" title="Bank Accounts" subtitle="Linked bank accounts" />
      </MenuSection>

      <MenuSection title="Preferences">
        <MenuItem icon="bell" title="Notifications" subtitle="Manage alerts and updates" />
        <MenuItem icon="moon" title="Appearance" subtitle="Dark mode, theme settings" />
        <MenuItem icon="globe" title="Language" subtitle="English" />
      </MenuSection>

      <MenuSection title="Security">
        <MenuItem icon="lock" title="Change PIN" subtitle="Update your security PIN" />
        <MenuItem icon="shield" title="Biometric Login" subtitle="Face ID / Fingerprint" />
        <MenuItem icon="smartphone" title="Devices" subtitle="Manage logged in devices" />
      </MenuSection>

      <MenuSection title="Support">
        <MenuItem icon="help-circle" title="Help Center" subtitle="FAQs and guides" />
        <MenuItem icon="message-circle" title="Contact Us" subtitle="Chat with support" />
        <MenuItem icon="file-text" title="Terms & Privacy" />
      </MenuSection>

      <View style={[styles.menuCard, { backgroundColor: theme.cardBackground, marginTop: Spacing.xl }]}>
        <MenuItem icon="log-out" title="Sign Out" danger onPress={handleLogout} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xl,
    gap: Spacing.lg,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  profileName: {
    ...Typography.h3,
    fontWeight: "600",
  },
  profileEmail: {
    ...Typography.small,
  },
  menuSection: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    ...Typography.caption,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: Spacing.sm,
    marginLeft: Spacing.xs,
  },
  menuCard: {
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  menuContent: {
    flex: 1,
    gap: 2,
  },
  menuTitle: {
    ...Typography.body,
    fontWeight: "500",
  },
  menuSubtitle: {
    ...Typography.caption,
  },
  detailsCard: {
    borderRadius: BorderRadius.sm,
    padding: Spacing.lg,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5E5",
  },
  detailLabel: {
    ...Typography.small,
    flex: 1,
  },
  detailValue: {
    ...Typography.body,
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
  },
  collapsibleHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xs,
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.small,
  },
});

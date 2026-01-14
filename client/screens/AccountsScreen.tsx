import { View, ScrollView, StyleSheet, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { Feather } from "@expo/vector-icons";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";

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

export default function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { user, logout } = useAuth();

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
});

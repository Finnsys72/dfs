import React from "react";
import { View, ScrollView, StyleSheet, Pressable, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

export default function YourRMScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();

  const rmDetails = {
    name: "Durga Financial Services",
    designation: "Relationship Manager",
    phone: "+91 9876543210",
    email: "support@durgafinancial.com",
    address: "123 Financial District, Mumbai, Maharashtra 400001",
  };

  const handleCall = () => {
    Linking.openURL(`tel:${rmDetails.phone}`);
  };

  const handleEmail = () => {
    Linking.openURL(`mailto:${rmDetails.email}`);
  };

  const handleWhatsApp = () => {
    const phoneNumber = rmDetails.phone.replace(/[^0-9]/g, '');
    Linking.openURL(`https://wa.me/${phoneNumber}`);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
    >
      <View style={[styles.profileCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={[styles.avatarContainer, { backgroundColor: theme.primary }]}>
          <ThemedText style={styles.avatarText}>RM</ThemedText>
        </View>
        
        <ThemedText style={[styles.rmName, { color: theme.text }]}>
          {rmDetails.name}
        </ThemedText>
        <ThemedText style={[styles.rmDesignation, { color: theme.textSecondary }]}>
          {rmDetails.designation}
        </ThemedText>
      </View>

      <View style={[styles.contactCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
          Contact Information
        </ThemedText>

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="phone" size={20} color={theme.primary} />
          </View>
          <View style={styles.contactInfo}>
            <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>
              Phone
            </ThemedText>
            <ThemedText style={[styles.contactValue, { color: theme.text }]}>
              {rmDetails.phone}
            </ThemedText>
          </View>
        </View>

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="mail" size={20} color={theme.primary} />
          </View>
          <View style={styles.contactInfo}>
            <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>
              Email
            </ThemedText>
            <ThemedText style={[styles.contactValue, { color: theme.text }]}>
              {rmDetails.email}
            </ThemedText>
          </View>
        </View>

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="map-pin" size={20} color={theme.primary} />
          </View>
          <View style={styles.contactInfo}>
            <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>
              Address
            </ThemedText>
            <ThemedText style={[styles.contactValue, { color: theme.text }]}>
              {rmDetails.address}
            </ThemedText>
          </View>
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable 
          style={[styles.actionButton, { backgroundColor: theme.success }]}
          onPress={handleCall}
        >
          <Feather name="phone" size={20} color="#fff" />
          <ThemedText style={styles.actionButtonText}>Call</ThemedText>
        </Pressable>
        
        <Pressable 
          style={[styles.actionButton, { backgroundColor: '#25D366' }]}
          onPress={handleWhatsApp}
        >
          <Feather name="message-circle" size={20} color="#fff" />
          <ThemedText style={styles.actionButtonText}>WhatsApp</ThemedText>
        </Pressable>
        
        <Pressable 
          style={[styles.actionButton, { backgroundColor: theme.primary }]}
          onPress={handleEmail}
        >
          <Feather name="mail" size={20} color="#fff" />
          <ThemedText style={styles.actionButtonText}>Email</ThemedText>
        </Pressable>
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
    gap: Spacing.lg,
  },
  profileCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    alignItems: "center",
    gap: Spacing.md,
  },
  avatarContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
  },
  rmName: {
    ...Typography.h2,
    fontWeight: "700",
    textAlign: "center",
  },
  rmDesignation: {
    ...Typography.body,
    textAlign: "center",
  },
  contactCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.md,
  },
  sectionTitle: {
    ...Typography.h4,
    fontWeight: "600",
    marginBottom: Spacing.sm,
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },
  contactInfo: {
    flex: 1,
  },
  contactLabel: {
    ...Typography.caption,
  },
  contactValue: {
    ...Typography.body,
    fontWeight: "500",
  },
  actionsRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  actionButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
});

import React, { useEffect, useRef } from "react";
import { View, ScrollView, StyleSheet, Pressable, Linking, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";

export default function YourRMScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const pushedRef = useRef(false);

  // Push CONTACT_RM event to CRM when user opens RM details (once per mount)
  useEffect(() => {
    if (pushedRef.current || !user?.invid) return;
    pushedRef.current = true;
    const url = new URL("/api/crm/user-action", getApiUrl());
    fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CONTACT_RM",
        userId: String(user.invid),
        clientName: user.invname || "",
        metadata: {
          source: "RM_DETAILS_SCREEN",
          rmName: "Team DFS",
          rmCompany: "Durga Financial Services Pvt. Ltd",
          rmPhone: "01294318844",
          rmEmail: "durgafinplan@gmail.com",
        },
      }),
    }).catch(() => {});
  }, [user?.invid, user?.invname]);

  const handlePostQuery = () => {
    navigation.navigate("AccountsTab", { screen: "SupportTicket" });
  };

  const rmDetails = {
    name: "Team DFS",
    company: "Durga Financial Services Pvt. Ltd",
    address: "G 15 Ground Floor, Vardhman Mall\nSector 19, Faridabad, Haryana 121002",
    phone: "01294318844",
    email: "durgafinplan@gmail.com",
    website: "https://www.honeymoneydhani.com",
    bio: "Durga Financial Services is an AMFI Registered Mutual Fund Distributor committed to helping clients achieve their financial goals. We provide personalized investment advisory, portfolio management, and wealth planning services with a focus on transparency and long-term growth.",
  };

  const handleWhatsApp = () => {
    Linking.openURL(`https://wa.me/919540000561?text=Hi, I would like to chat about my portfolio.`);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl + 100,
          flexGrow: 1,
        },
      ]}
      showsVerticalScrollIndicator={true}
      scrollIndicatorInsets={{ right: 1 }}
      bounces={true}
      alwaysBounceVertical={true}
    >
      <View style={[styles.profileCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.profileHeader}>
          <View style={[styles.avatarContainer, { backgroundColor: theme.primary + '20' }]}>
            <View style={[styles.avatarInner, { backgroundColor: theme.primary }]}>
              <ThemedText style={styles.avatarText}>DFS</ThemedText>
            </View>
          </View>
          
          <View style={styles.profileInfo}>
            <ThemedText style={[styles.rmName, { color: theme.text }]}>
              {rmDetails.name}
            </ThemedText>
            <ThemedText style={[styles.rmDetails, { color: theme.textSecondary }]}>
              {rmDetails.company}
            </ThemedText>
            <ThemedText style={[styles.rmDetails, { color: theme.textSecondary, fontSize: 12, marginTop: 2 }]}>
              AMFI Registered Mutual Fund Distributor (ARN - 3350)
            </ThemedText>
          </View>
        </View>
      </View>

      <View style={[styles.contactCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
          Contact
        </ThemedText>

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="phone" size={18} color={theme.primary} />
          </View>
          <ThemedText style={[styles.contactValue, { color: theme.text }]}>
            {rmDetails.phone}
          </ThemedText>
        </View>

        <Pressable style={styles.contactRow} onPress={() => Linking.openURL(`mailto:${rmDetails.email}`)}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="mail" size={18} color={theme.primary} />
          </View>
          <ThemedText style={[styles.contactValue, { color: theme.text }]} numberOfLines={1}>
            {rmDetails.email}
          </ThemedText>
        </Pressable>

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="map-pin" size={18} color={theme.primary} />
          </View>
          <ThemedText style={[styles.contactValue, { color: theme.text }]}>
            {rmDetails.address}
          </ThemedText>
        </View>

        <Pressable style={styles.contactRow} onPress={() => Linking.openURL(rmDetails.website)}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="globe" size={18} color={theme.primary} />
          </View>
          <ThemedText style={[styles.contactValue, { color: '#0A4D68' }]}>
            {rmDetails.website}
          </ThemedText>
        </Pressable>
      </View>

      <View style={[styles.bioCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.sectionTitle, { color: theme.text }]}>
          About Me
        </ThemedText>
        <ThemedText style={[styles.bioText, { color: theme.textSecondary }]}>
          {rmDetails.bio}
        </ThemedText>
      </View>

      <View style={styles.actionsContainer}>
        <Pressable 
          style={({ pressed }) => [styles.whatsappButton, { opacity: pressed ? 0.8 : 1 }]}
          onPress={handleWhatsApp}
        >
          <Feather name="message-circle" size={20} color="#fff" />
          <ThemedText style={styles.whatsappButtonText}>Chat Now (WhatsApp)</ThemedText>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.queryButton, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
          onPress={handlePostQuery}
        >
          <Feather name="edit-3" size={20} color="#fff" />
          <ThemedText style={styles.whatsappButtonText}>Post your Query</ThemedText>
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
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.lg,
  },
  avatarContainer: {
    width: 100,
    height: 120,
    borderRadius: BorderRadius.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarInner: {
    width: 80,
    height: 100,
    borderRadius: BorderRadius.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: {
    fontSize: 28,
    fontWeight: "700",
    color: "#fff",
  },
  profileInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  rmName: {
    fontSize: 20,
    fontWeight: "700",
  },
  rmDetails: {
    fontSize: 14,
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
  },
  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  contactValue: {
    ...Typography.body,
    fontWeight: "500",
    flex: 1,
  },
  bioCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 2,
    gap: Spacing.md,
  },
  bioText: {
    ...Typography.body,
    lineHeight: 22,
    textAlign: "justify",
  },
  actionsContainer: {
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  whatsappButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
    backgroundColor: '#25D366',
  },
  whatsappButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
  queryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
});

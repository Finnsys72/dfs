import React from "react";
import { View, ScrollView, StyleSheet, Pressable, Linking, Image } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

export default function YourRMScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const rmDetails = {
    name: "Rajesh Kumar",
    age: 35,
    birthday: "15 Aug 1990",
    gender: "Male",
    maritalStatus: "Married",
    phone: "+91 9876543210",
    email: "rajesh.kumar@durgafinancial.com",
    linkedin: "https://linkedin.com/in/rajeshkumar",
    instagram: "https://instagram.com/rajeshkumar",
    facebook: "https://facebook.com/rajeshkumar",
    bio: "With over 12 years of experience in financial advisory, I specialize in mutual funds and wealth management. I am fluent in English, Hindi, and Marathi. Outside work, I enjoy reading financial literature, playing cricket, and spending quality time with family. My passion lies in helping clients achieve their financial goals through personalized investment strategies.",
  };

  const handleWhatsApp = () => {
    const phoneNumber = rmDetails.phone.replace(/[^0-9]/g, '');
    Linking.openURL(`https://wa.me/${phoneNumber}?text=Hi, I would like to chat about my portfolio.`);
  };

  const handleBookCounselling = () => {
    Linking.openURL(`mailto:${rmDetails.email}?subject=Book a Free Online Counselling&body=Hi ${rmDetails.name},%0A%0AI would like to book a free online counselling session.%0A%0APlease let me know your available slots.%0A%0AThank you.`);
  };

  const openSocialLink = (url: string) => {
    Linking.openURL(url);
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
              <ThemedText style={styles.avatarText}>RK</ThemedText>
            </View>
          </View>
          
          <View style={styles.profileInfo}>
            <ThemedText style={[styles.rmName, { color: theme.text }]}>
              {rmDetails.name}
            </ThemedText>
            <ThemedText style={[styles.rmDetails, { color: theme.textSecondary }]}>
              Age {rmDetails.age} ({rmDetails.birthday})
            </ThemedText>
            <ThemedText style={[styles.rmDetails, { color: theme.textSecondary }]}>
              {rmDetails.gender} | {rmDetails.maritalStatus}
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

        <View style={styles.contactRow}>
          <View style={[styles.iconContainer, { backgroundColor: theme.primary + '15' }]}>
            <Feather name="mail" size={18} color={theme.primary} />
          </View>
          <ThemedText style={[styles.contactValue, { color: theme.text }]} numberOfLines={1}>
            {rmDetails.email}
          </ThemedText>
        </View>

        <View style={styles.socialRow}>
          <Pressable
            style={({ pressed }) => [styles.socialButton, { backgroundColor: '#0077B5', opacity: pressed ? 0.7 : 1 }]}
            onPress={() => openSocialLink(rmDetails.linkedin)}
          >
            <Feather name="linkedin" size={20} color="#fff" />
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.socialButton, { backgroundColor: '#E4405F', opacity: pressed ? 0.7 : 1 }]}
            onPress={() => openSocialLink(rmDetails.instagram)}
          >
            <Feather name="instagram" size={20} color="#fff" />
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.socialButton, { backgroundColor: '#1877F2', opacity: pressed ? 0.7 : 1 }]}
            onPress={() => openSocialLink(rmDetails.facebook)}
          >
            <Feather name="facebook" size={20} color="#fff" />
          </Pressable>
        </View>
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
          style={({ pressed }) => [styles.primaryButton, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
          onPress={handleBookCounselling}
        >
          <Feather name="calendar" size={20} color="#fff" />
          <ThemedText style={styles.primaryButtonText}>Book a Free Online Counselling</ThemedText>
        </Pressable>
        
        <Pressable 
          style={({ pressed }) => [styles.whatsappButton, { opacity: pressed ? 0.8 : 1 }]}
          onPress={handleWhatsApp}
        >
          <Feather name="message-circle" size={20} color="#fff" />
          <ThemedText style={styles.whatsappButtonText}>Chat Now (WhatsApp)</ThemedText>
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
  socialRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  socialButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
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
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  primaryButtonText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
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
});

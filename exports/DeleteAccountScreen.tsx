import { View, StyleSheet, TextInput, Pressable, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { useState } from "react";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { pushCrmAction } from "@/lib/crm-actions";

const REQUIREMENTS = [
  "All pending transactions must be completed",
  "All SIPs must be cancelled",
  "Portfolio value must be zero (fully redeemed)",
  "No pending disputes or grievances",
];

export default function DeleteAccountScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const [confirmText, setConfirmText] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const isConfirmed = confirmText.trim().toUpperCase() === "DELETE";

  const handleDelete = async () => {
    if (!isConfirmed) return;

    pushCrmAction(
      "DELETE_ACCOUNT_CONFIRMED",
      user?.invid || user?.usr || "",
      user?.invname || "",
      { email: user?.usr }
    );

    const userName = user?.invname || "User";
    const subject = encodeURIComponent("Request to Delete my Account with DFS");
    const body = encodeURIComponent(
      `Dear Sir,\n\nI hereby confirm that I wish to permanently delete my account with Durga Financial Services.\n\nI understand that:\n- All pending transactions must be completed\n- All SIPs must be cancelled\n- Portfolio value must be zero (fully redeemed)\n- No pending disputes or grievances\n\nPlease process my account deletion request at the earliest.\n\nThanks and Regards,\n${userName}\n${user?.usr || ""}`
    );

    const mailUrl = `mailto:durgafinplan@gmail.com?subject=${subject}&body=${body}`;
    try {
      const canOpen = await Linking.canOpenURL(mailUrl);
      if (canOpen) {
        await Linking.openURL(mailUrl);
      }
    } catch (_) {}

    setSubmitted(true);
  };

  if (submitted) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.backgroundRoot, paddingTop: headerHeight + Spacing.xl, paddingHorizontal: Spacing.lg }]}
      >
        <View style={[styles.successCard, { backgroundColor: theme.cardBackground }]}>
          <View style={[styles.successIcon, { backgroundColor: "#00C89620" }]}>
            <Feather name="check-circle" size={40} color="#00C896" />
          </View>
          <ThemedText style={[styles.successTitle, { color: theme.text }]}>
            Request Submitted
          </ThemedText>
          <ThemedText style={[styles.successMessage, { color: theme.textSecondary }]}>
            Your account deletion request has been sent. Our team will review and process it within 5-7 business days. You will receive a confirmation email once completed.
          </ThemedText>
          <Pressable
            style={({ pressed }) => [
              styles.logoutBtn,
              { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 },
            ]}
            onPress={logout}
          >
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 15 }}>
              Sign Out
            </ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: headerHeight + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.warningBanner, { backgroundColor: "#FEF2F2", borderColor: "#FECACA" }]}>
        <Feather name="alert-triangle" size={18} color="#E63946" />
        <View style={{ flex: 1 }}>
          <ThemedText style={styles.warningTitle}>This action cannot be undone</ThemedText>
          <ThemedText style={[styles.warningText, { color: theme.textSecondary }]}>
            Deleting your account will permanently remove all your data, transaction history, and investment records.
          </ThemedText>
        </View>
      </View>

      <ThemedText style={[styles.sectionHeading, { color: theme.text }]}>
        Requirements Before Deletion
      </ThemedText>

      <View style={{ gap: Spacing.sm }}>
        {REQUIREMENTS.map((text, idx) => (
          <View
            key={idx}
            style={[styles.requirementCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
          >
            <View style={[styles.requirementCircle, { borderColor: theme.textTertiary }]} />
            <ThemedText style={[styles.requirementText, { color: theme.text }]}>
              {text}
            </ThemedText>
          </View>
        ))}
      </View>

      <View style={{ marginTop: Spacing.xl }}>
        <ThemedText style={[styles.confirmLabel, { color: theme.text }]}>
          Type <ThemedText style={{ fontWeight: "800" }}>DELETE</ThemedText> to confirm
        </ThemedText>
        <TextInput
          style={[
            styles.confirmInput,
            {
              color: theme.text,
              backgroundColor: theme.cardBackground,
              borderColor: confirmText.length > 0
                ? (isConfirmed ? "#22C55E" : "#E63946")
                : theme.border,
            },
          ]}
          value={confirmText}
          onChangeText={setConfirmText}
          placeholder="Type DELETE"
          placeholderTextColor={theme.textTertiary}
          autoCapitalize="characters"
          autoCorrect={false}
          testID="input-delete-confirm"
        />
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.deleteButton,
          {
            backgroundColor: isConfirmed ? "#E63946" : theme.border,
            opacity: pressed && isConfirmed ? 0.85 : 1,
          },
        ]}
        onPress={handleDelete}
        disabled={!isConfirmed}
        testID="button-delete-account"
      >
        <Feather name="trash-2" size={18} color={isConfirmed ? "#FFFFFF" : theme.textTertiary} />
        <ThemedText
          style={[
            styles.deleteButtonText,
            { color: isConfirmed ? "#FFFFFF" : theme.textTertiary },
          ]}
        >
          Permanently Delete Account
        </ThemedText>
      </Pressable>

      <ThemedText style={[styles.footerNote, { color: theme.textTertiary }]}>
        After submitting, our team will verify the requirements and process your request within 5-7 business days. A confirmation email will be sent to your registered email address.
      </ThemedText>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  warningBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  warningTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#E63946",
    marginBottom: 2,
  },
  warningText: {
    fontSize: 12,
    lineHeight: 17,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: Spacing.md,
    fontStyle: "italic",
  },
  requirementCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    gap: Spacing.md,
  },
  requirementCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  requirementText: {
    fontSize: 13,
    fontWeight: "500",
    flex: 1,
    lineHeight: 19,
  },
  confirmLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: Spacing.sm,
  },
  confirmInput: {
    fontSize: 16,
    fontWeight: "600",
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
    letterSpacing: 2,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.xl,
    gap: Spacing.sm,
  },
  deleteButtonText: {
    fontSize: 16,
    fontWeight: "700",
  },
  footerNote: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.md,
  },
  successCard: {
    alignItems: "center",
    padding: Spacing.xl * 2,
    borderRadius: BorderRadius.sm,
    gap: Spacing.lg,
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  successTitle: {
    fontSize: 20,
    fontWeight: "700",
  },
  successMessage: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  logoutBtn: {
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.md,
  },
});

import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Platform } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl, apiRequest } from "@/lib/query-client";

interface Referral {
  name: string;
  mobile: string;
  email: string;
}

const emptyReferral = (): Referral => ({ name: "", mobile: "", email: "" });

export default function ReferUsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const navigation = useNavigation();
  const { user } = useAuth();

  const [referrals, setReferrals] = useState<Referral[]>([emptyReferral()]);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const updateReferral = (index: number, field: keyof Referral, value: string) => {
    setReferrals(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const addReferral = () => {
    if (referrals.length < 10) {
      setReferrals(prev => [...prev, emptyReferral()]);
    }
  };

  const removeReferral = (index: number) => {
    if (referrals.length > 1) {
      setReferrals(prev => prev.filter((_, i) => i !== index));
    }
  };

  const isValid = () => {
    return referrals.every(r => r.name.trim() && r.mobile.trim().length >= 10);
  };

  const mutation = useMutation({
    mutationFn: async () => {
      const validReferrals = referrals.filter(r => r.name.trim() && r.mobile.trim());
      if (validReferrals.length === 0) {
        throw new Error("Please add at least one referral with name and mobile.");
      }
      const url = new URL("/api/referrals", getApiUrl());
      const response = await apiRequest("POST", url.toString(), {
        referredBy: user?.invname || user?.usr || "Unknown",
        referredByEmail: user?.usr || "",
        referrals: validReferrals,
      });
      return response;
    },
    onSuccess: () => {
      setSubmitted(true);
      setErrorMsg("");
    },
    onError: (err: any) => {
      setErrorMsg(err.message || "Failed to submit referrals. Please try again.");
    },
  });

  if (submitted) {
    return (
      <View style={[styles.container, { paddingTop: headerHeight + Spacing.xl }]}>
        <View style={[styles.successCard, { backgroundColor: theme.cardBackground }]}>
          <View style={[styles.successIcon, { backgroundColor: "#00C89620" }]}>
            <Feather name="check-circle" size={48} color="#00C896" />
          </View>
          <ThemedText style={[styles.successTitle, { color: theme.text }]}>
            Thank You!
          </ThemedText>
          <ThemedText style={[styles.successSubtitle, { color: theme.textSecondary }]}>
            Your {referrals.filter(r => r.name.trim()).length} referral(s) have been submitted successfully. We appreciate your trust in Durga Financial Services.
          </ThemedText>
          <Pressable
            style={({ pressed }) => [styles.doneBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
            onPress={() => navigation.goBack()}
          >
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 16 }}>Done</ThemedText>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingHorizontal: Spacing.md, paddingBottom: 100 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.infoCard, { backgroundColor: "#00C89610" }]}>
        <Feather name="gift" size={20} color="#00C896" />
        <ThemedText style={[styles.infoText, { color: theme.textSecondary }]}>
          Refer your friends and family to Durga Financial Services. Help them start their investment journey!
        </ThemedText>
      </View>

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: "#E6394615", borderColor: "#E63946" }]}>
          <Feather name="alert-circle" size={16} color="#E63946" />
          <ThemedText style={{ color: "#E63946", fontSize: 13, flex: 1 }}>{errorMsg}</ThemedText>
        </View>
      ) : null}

      {referrals.map((referral, index) => (
        <View key={index} style={[styles.referralCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <View style={styles.referralHeader}>
            <View style={[styles.referralBadge, { backgroundColor: theme.primary }]}>
              <ThemedText style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}>{index + 1}</ThemedText>
            </View>
            <ThemedText style={[styles.referralLabel, { color: theme.text }]}>
              Referral {index + 1}
            </ThemedText>
            {referrals.length > 1 ? (
              <Pressable
                onPress={() => removeReferral(index)}
                style={({ pressed }) => [styles.removeBtn, { opacity: pressed ? 0.6 : 1 }]}
                hitSlop={8}
              >
                <Feather name="x-circle" size={20} color="#E63946" />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Name *</ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
              value={referral.name}
              onChangeText={(v) => updateReferral(index, "name", v)}
              placeholder="Full name"
              placeholderTextColor={theme.textTertiary}
              autoCapitalize="words"
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Mobile *</ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
              value={referral.mobile}
              onChangeText={(v) => updateReferral(index, "mobile", v.replace(/[^0-9]/g, ""))}
              placeholder="10-digit mobile number"
              placeholderTextColor={theme.textTertiary}
              keyboardType="phone-pad"
              maxLength={10}
            />
          </View>

          <View style={styles.fieldGroup}>
            <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Email</ThemedText>
            <TextInput
              style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
              value={referral.email}
              onChangeText={(v) => updateReferral(index, "email", v)}
              placeholder="Email address (optional)"
              placeholderTextColor={theme.textTertiary}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
        </View>
      ))}

      {referrals.length < 10 ? (
        <Pressable
          style={({ pressed }) => [styles.addBtn, { borderColor: "#00C896", opacity: pressed ? 0.7 : 1 }]}
          onPress={addReferral}
        >
          <Feather name="plus-circle" size={20} color="#00C896" />
          <ThemedText style={{ color: "#00C896", fontWeight: "600", fontSize: 15 }}>
            Add Another Referral ({referrals.length}/10)
          </ThemedText>
        </Pressable>
      ) : (
        <View style={[styles.maxNote, { backgroundColor: "#E5A52515" }]}>
          <Feather name="info" size={14} color="#E5A525" />
          <ThemedText style={{ color: "#E5A525", fontSize: 13 }}>Maximum 10 referrals reached</ThemedText>
        </View>
      )}

      <Pressable
        style={({ pressed }) => [
          styles.submitBtn,
          { backgroundColor: isValid() ? "#00C896" : "#00C89660", opacity: pressed && isValid() ? 0.85 : 1 },
        ]}
        onPress={() => { if (isValid()) mutation.mutate(); }}
        disabled={mutation.isPending || !isValid()}
      >
        {mutation.isPending ? (
          <ActivityIndicator color="#FFFFFF" size="small" />
        ) : (
          <>
            <Feather name="send" size={18} color="#FFFFFF" />
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 16 }}>
              Submit {referrals.filter(r => r.name.trim()).length > 0 ? `${referrals.filter(r => r.name.trim()).length} ` : ""}Referral{referrals.filter(r => r.name.trim()).length !== 1 ? "s" : ""}
            </ThemedText>
          </>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
  },
  infoCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  referralCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  referralHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: Spacing.md,
  },
  referralBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  referralLabel: {
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  removeBtn: {
    padding: 2,
  },
  fieldGroup: {
    marginBottom: Spacing.sm,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "500",
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    fontSize: 15,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    marginBottom: Spacing.lg,
  },
  maxNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.lg,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xl,
  },
  successCard: {
    alignItems: "center",
    padding: Spacing.xl,
    borderRadius: BorderRadius.xl,
    width: "100%",
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  successSubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  doneBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xl * 2,
    borderRadius: BorderRadius.lg,
  },
});

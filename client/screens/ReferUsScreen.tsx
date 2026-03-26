import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Platform, Modal, Linking } from "react-native";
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
  const [showEmailPreview, setShowEmailPreview] = useState(false);
  const [currentPreviewIndex, setCurrentPreviewIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const clientName = user?.invname || "Your Friend";

  const getEmailBody = (referral: Referral) => {
    return `Hi ${referral.name},\n\nI have added your name as a reference to my Financial Advisor - Durga Financial Services Pvt. Ltd., an AMFI Registered Mutual Fund Distributor.\n\nThey are really good at their job and they have a robust process to handle your Financial Journey.\n\nTry to check their services by loading their mobile app "Durga Financial Services" from iOS or Android Stores, or call them freely at: 01294318844\n\nWebsite: https://www.honeymoneydhani.com/\n\nWarm Regards,\n${clientName}`;
  };

  const sendEmailForReferral = (referral: Referral) => {
    const subject = encodeURIComponent(`${clientName} recommends Durga Financial Services`);
    const body = encodeURIComponent(getEmailBody(referral));
    const email = referral.email?.trim();
    const mailto = email ? `mailto:${email}?subject=${subject}&body=${body}` : `mailto:?subject=${subject}&body=${body}`;
    Linking.openURL(mailto);
  };

  const sendWhatsAppForReferral = (referral: Referral) => {
    const text = encodeURIComponent(getEmailBody(referral));
    const mobile = referral.mobile?.trim();
    const phone = mobile ? `91${mobile}` : "";
    const url = phone ? `whatsapp://send?phone=${phone}&text=${text}` : `whatsapp://send?text=${text}`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://wa.me/${phone}?text=${text}`);
    });
  };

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
      setCurrentPreviewIndex(0);
      setShowEmailPreview(true);
    },
    onError: (err: any) => {
      setErrorMsg(err.message || "Failed to submit referrals. Please try again.");
    },
  });

  const validReferrals = referrals.filter(r => r.name.trim());
  const currentReferral = validReferrals[currentPreviewIndex];

  if (submitted && !showEmailPreview) {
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
            Your {validReferrals.length} referral(s) have been submitted successfully. We appreciate your trust in Durga Financial Services.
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

      <Modal
        visible={showEmailPreview}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEmailPreview(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.emailModal, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.emailModalHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                <Feather name="mail" size={20} color="#00C896" />
                <ThemedText style={{ fontSize: 16, fontWeight: "700", color: theme.text }}>
                  Email Preview
                </ThemedText>
              </View>
              {validReferrals.length > 1 ? (
                <ThemedText style={{ fontSize: 12, color: theme.textSecondary }}>
                  {currentPreviewIndex + 1} of {validReferrals.length}
                </ThemedText>
              ) : null}
              <Pressable onPress={() => setShowEmailPreview(false)} hitSlop={8}>
                <Feather name="x" size={22} color={theme.textSecondary} />
              </Pressable>
            </View>

            {currentReferral ? (
              <>
                <View style={[styles.emailToRow, { borderColor: theme.border }]}>
                  <ThemedText style={{ fontSize: 12, color: theme.textSecondary, fontWeight: "600" }}>TO:</ThemedText>
                  <ThemedText style={{ fontSize: 14, color: theme.text, flex: 1 }}>
                    {currentReferral.name}{currentReferral.email ? ` <${currentReferral.email}>` : ""}
                  </ThemedText>
                </View>

                <ScrollView style={styles.emailBodyScroll} showsVerticalScrollIndicator={true}>
                  <ThemedText style={[styles.emailBodyText, { color: theme.text }]}>
                    {getEmailBody(currentReferral)}
                  </ThemedText>
                </ScrollView>

                <View style={styles.sendBtnRow}>
                  <Pressable
                    style={({ pressed }) => [styles.sendEmailBtn, { opacity: pressed ? 0.8 : 1 }]}
                    onPress={() => sendEmailForReferral(currentReferral)}
                  >
                    <Feather name="mail" size={16} color="#FFFFFF" />
                    <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 14 }}>Send Email</ThemedText>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [styles.sendWhatsAppBtn, { opacity: pressed ? 0.8 : 1 }]}
                    onPress={() => sendWhatsAppForReferral(currentReferral)}
                  >
                    <Feather name="message-circle" size={16} color="#FFFFFF" />
                    <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 14 }}>WhatsApp</ThemedText>
                  </Pressable>
                </View>

                {validReferrals.length > 1 ? (
                  <View style={styles.emailActions}>
                    {currentPreviewIndex > 0 ? (
                      <Pressable
                        style={({ pressed }) => [styles.emailNavBtn, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
                        onPress={() => setCurrentPreviewIndex(prev => prev - 1)}
                      >
                        <Feather name="chevron-left" size={16} color={theme.textSecondary} />
                        <ThemedText style={{ color: theme.textSecondary, fontSize: 13 }}>Prev</ThemedText>
                      </Pressable>
                    ) : <View />}
                    {currentPreviewIndex < validReferrals.length - 1 ? (
                      <Pressable
                        style={({ pressed }) => [styles.emailNavBtn, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
                        onPress={() => setCurrentPreviewIndex(prev => prev + 1)}
                      >
                        <ThemedText style={{ color: theme.textSecondary, fontSize: 13 }}>Next</ThemedText>
                        <Feather name="chevron-right" size={16} color={theme.textSecondary} />
                      </Pressable>
                    ) : <View />}
                  </View>
                ) : null}

                <Pressable
                  style={({ pressed }) => ({ alignSelf: "center", paddingVertical: Spacing.sm, opacity: pressed ? 0.6 : 1 })}
                  onPress={() => setShowEmailPreview(false)}
                >
                  <ThemedText style={{ color: theme.textSecondary, fontSize: 13 }}>Skip & Continue</ThemedText>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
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
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
  },
  emailModal: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    maxHeight: "85%",
  },
  emailModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: Spacing.md,
  },
  emailToRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    marginBottom: Spacing.sm,
  },
  emailBodyScroll: {
    maxHeight: 300,
    marginBottom: Spacing.md,
  },
  emailBodyText: {
    fontSize: 14,
    lineHeight: 22,
  },
  emailActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: Spacing.xs,
  },
  emailNavBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  sendBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: Spacing.sm,
  },
  sendEmailBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: BorderRadius.lg,
    backgroundColor: "#0A4D68",
  },
  sendWhatsAppBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: BorderRadius.lg,
    backgroundColor: "#25D366",
  },
});

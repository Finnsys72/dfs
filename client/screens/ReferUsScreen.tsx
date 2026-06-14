import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Platform, Modal, Linking } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl, apiRequest } from "@/lib/query-client";

interface Referral {
  name: string;
  mobile: string;
  email: string;
}

type ScreenStep = "form" | "preview" | "askMore" | "done";

export default function ReferUsScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();

  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<ScreenStep>("form");
  const [totalSubmitted, setTotalSubmitted] = useState(0);
  const [currentReferral, setCurrentReferral] = useState<Referral | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const clientName = user?.invname || "Your Friend";

  const getEmailBody = (referral: Referral) => {
    return `Hi ${referral.name},\n\nI have added your name as a reference to my Financial Advisor - Durga Financial Services Pvt. Ltd., an AMFI Registered Mutual Fund Distributor.\n\nThey are really good at their job and they have a robust process to handle your Financial Journey.\n\nTry to check their services by loading their mobile app "Durga Financial Services" from iOS or Android Stores, or call them freely at: 01294318844\n\nWebsite: https://www.honeymoneydhani.com/\n\nWarm Regards,\n${clientName}`;
  };

  const sendViaEmail = (referral: Referral) => {
    const subject = encodeURIComponent(`${clientName} recommends Durga Financial Services`);
    const body = encodeURIComponent(getEmailBody(referral));
    const to = referral.email?.trim();
    const mailto = to ? `mailto:${to}?subject=${subject}&body=${body}` : `mailto:?subject=${subject}&body=${body}`;
    Linking.openURL(mailto);
  };

  const sendViaWhatsApp = (referral: Referral) => {
    const text = encodeURIComponent(getEmailBody(referral));
    const phone = referral.mobile?.trim() ? `91${referral.mobile.trim()}` : "";
    const url = phone ? `whatsapp://send?phone=${phone}&text=${text}` : `whatsapp://send?text=${text}`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://wa.me/${phone}?text=${text}`);
    });
  };

  const isValid = () => name.trim().length > 0 && mobile.trim().length >= 10;

  const mutation = useMutation({
    mutationFn: async () => {
      const referral: Referral = { name: name.trim(), mobile: mobile.trim(), email: email.trim() };
      const url = new URL("/api/referrals", getApiUrl());
      await apiRequest("POST", url.toString(), {
        referredBy: user?.invname || user?.usr || "Unknown",
        referredByEmail: user?.usr || "",
        referrals: [referral],
      });
      return referral;
    },
    onSuccess: (referral) => {
      setCurrentReferral(referral);
      setTotalSubmitted(prev => prev + 1);
      setErrorMsg("");
      setStep("preview");
    },
    onError: (err: any) => {
      setErrorMsg(err.message || "Failed to submit. Please try again.");
    },
  });

  const resetForm = () => {
    setName("");
    setMobile("");
    setEmail("");
    setErrorMsg("");
    setStep("form");
    setCurrentReferral(null);
  };

  if (step === "done") {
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
            You have referred {totalSubmitted} person{totalSubmitted !== 1 ? "s" : ""} successfully. We appreciate your trust in Durga Financial Services.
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

  if (step === "askMore") {
    return (
      <View style={[styles.container, { paddingTop: headerHeight + Spacing.xl }]}>
        <View style={[styles.successCard, { backgroundColor: theme.cardBackground }]}>
          <View style={[styles.successIcon, { backgroundColor: "#00C89620" }]}>
            <Feather name="user-check" size={40} color="#00C896" />
          </View>
          <ThemedText style={[styles.successTitle, { color: theme.text }]}>
            Referral Sent!
          </ThemedText>
          <ThemedText style={[styles.successSubtitle, { color: theme.textSecondary }]}>
            {currentReferral?.name} has been referred successfully.{"\n"}You have referred {totalSubmitted} person{totalSubmitted !== 1 ? "s" : ""} so far.
          </ThemedText>

          {totalSubmitted < 10 ? (
            <>
              <ThemedText style={{ fontSize: 16, fontWeight: "600", color: theme.text, marginBottom: Spacing.md }}>
                Want to add more references?
              </ThemedText>
              <View style={{ flexDirection: "row", gap: 12, width: "100%" }}>
                <Pressable
                  style={({ pressed }) => [styles.askMoreBtn, { backgroundColor: "#00C896", opacity: pressed ? 0.8 : 1 }]}
                  onPress={resetForm}
                >
                  <Feather name="plus" size={18} color="#FFFFFF" />
                  <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 15 }}>Yes, Add More</ThemedText>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.askMoreBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
                  onPress={() => setStep("done")}
                >
                  <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 15 }}>No, I'm Done</ThemedText>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <View style={[styles.maxNote, { backgroundColor: "#E5A52515" }]}>
                <Feather name="info" size={14} color="#E5A525" />
                <ThemedText style={{ color: "#E5A525", fontSize: 13 }}>Maximum 10 referrals reached</ThemedText>
              </View>
              <Pressable
                style={({ pressed }) => [styles.doneBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1, marginTop: Spacing.md }]}
                onPress={() => setStep("done")}
              >
                <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 16 }}>Done</ThemedText>
              </Pressable>
            </>
          )}
        </View>
      </View>
    );
  }

  if (step === "preview" && currentReferral) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.background }}
        contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingHorizontal: Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
      >
        <View style={[styles.previewHeader, { backgroundColor: "#00C89615" }]}>
          <Feather name="check-circle" size={24} color="#00C896" />
          <View style={{ flex: 1 }}>
            <ThemedText style={{ fontSize: 15, fontWeight: "700", color: "#00C896" }}>Referral Submitted!</ThemedText>
            <ThemedText style={{ fontSize: 13, color: theme.textSecondary }}>
              Now send a message to {currentReferral.name}
            </ThemedText>
          </View>
        </View>

        <View style={[styles.emailToRow, { borderColor: theme.border, backgroundColor: theme.cardBackground, borderRadius: BorderRadius.lg, padding: Spacing.sm, marginBottom: Spacing.sm }]}>
          <ThemedText style={{ fontSize: 12, color: theme.textSecondary, fontWeight: "600" }}>TO:</ThemedText>
          <ThemedText style={{ fontSize: 14, color: theme.text, flex: 1 }}>
            {currentReferral.name}{currentReferral.email ? ` <${currentReferral.email}>` : ""} | {currentReferral.mobile}
          </ThemedText>
        </View>

        <View style={[styles.emailBodyCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <ThemedText style={[styles.emailBodyText, { color: theme.text }]}>
            {getEmailBody(currentReferral)}
          </ThemedText>
        </View>

        <View style={styles.sendBtnRow}>
          <Pressable
            style={({ pressed }) => [styles.sendEmailBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={() => {
              sendViaEmail(currentReferral);
              setStep("askMore");
            }}
          >
            <Feather name="mail" size={18} color="#FFFFFF" />
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 15 }}>Send Email</ThemedText>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.sendWhatsAppBtn, { opacity: pressed ? 0.8 : 1 }]}
            onPress={() => {
              sendViaWhatsApp(currentReferral);
              setStep("askMore");
            }}
          >
            <Feather name="message-circle" size={18} color="#FFFFFF" />
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", fontSize: 15 }}>WhatsApp</ThemedText>
          </Pressable>
        </View>

        <Pressable
          style={({ pressed }) => ({ alignSelf: "center", paddingVertical: Spacing.md, opacity: pressed ? 0.6 : 1 })}
          onPress={() => setStep("askMore")}
        >
          <ThemedText style={{ color: theme.textSecondary, fontSize: 14 }}>Skip Sending</ThemedText>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingHorizontal: Spacing.md, paddingBottom: insets.bottom + Spacing.xl }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.infoCard, { backgroundColor: "#00C89610" }]}>
        <Feather name="gift" size={20} color="#00C896" />
        <ThemedText style={[styles.infoText, { color: theme.textSecondary }]}>
          Refer your friends and family to Durga Financial Services. Help them start their investment journey!
        </ThemedText>
      </View>

      {totalSubmitted > 0 ? (
        <View style={[styles.counterBadge, { backgroundColor: theme.primary + "15" }]}>
          <Feather name="users" size={14} color={theme.primary} />
          <ThemedText style={{ fontSize: 13, color: theme.primary, fontWeight: "600" }}>
            {totalSubmitted} referral{totalSubmitted !== 1 ? "s" : ""} submitted so far
          </ThemedText>
        </View>
      ) : null}

      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: "#E6394615", borderColor: "#E63946" }]}>
          <Feather name="alert-circle" size={16} color="#E63946" />
          <ThemedText style={{ color: "#E63946", fontSize: 13, flex: 1 }}>{errorMsg}</ThemedText>
        </View>
      ) : null}

      <View style={[styles.referralCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <View style={styles.fieldGroup}>
          <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Name *</ThemedText>
          <TextInput
            style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
            value={name}
            onChangeText={setName}
            placeholder="Full name"
            placeholderTextColor={theme.textTertiary}
            autoCapitalize="words"
          />
        </View>

        <View style={styles.fieldGroup}>
          <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Mobile *</ThemedText>
          <TextInput
            style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
            value={mobile}
            onChangeText={(v) => setMobile(v.replace(/[^0-9]/g, ""))}
            placeholder="10-digit mobile number"
            placeholderTextColor={theme.textTertiary}
            keyboardType="phone-pad"
            maxLength={10}
          />
        </View>

        <View style={[styles.fieldGroup, { marginBottom: 0 }]}>
          <ThemedText style={[styles.fieldLabel, { color: theme.textSecondary }]}>Email</ThemedText>
          <TextInput
            style={[styles.input, { backgroundColor: theme.background, color: theme.text, borderColor: theme.border }]}
            value={email}
            onChangeText={setEmail}
            placeholder="Email address (optional)"
            placeholderTextColor={theme.textTertiary}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>
      </View>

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
            <ThemedText style={{ color: "#FFFFFF", fontWeight: "700", fontSize: 16 }}>Submit Referral</ThemedText>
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
  counterBadge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.md,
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
    marginBottom: Spacing.lg,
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
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xl,
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  emailToRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  emailBodyCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  emailBodyText: {
    fontSize: 14,
    lineHeight: 22,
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
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
    backgroundColor: "#0A4D68",
  },
  sendWhatsAppBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
    backgroundColor: "#25D366",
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
  askMoreBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: BorderRadius.lg,
  },
  maxNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    padding: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
});

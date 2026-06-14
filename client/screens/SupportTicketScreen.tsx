import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Platform } from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { getApiUrl, apiRequest } from "@/lib/query-client";

const CATEGORIES = [
  "Transaction Update Delay",
  "NAV Update Delay",
  "Portfolio Review & Discussion",
  "Schedule a Call / Connect With Me",
  "Non-Financial Transactions",
  "Financial Transactions",
  "Other Queries",
] as const;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;

type Category = typeof CATEGORIES[number];
type Priority = typeof PRIORITIES[number];

export default function SupportTicketScreen() {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { groupId } = useFamily();

  const [subject, setSubject] = useState("");
  const [notes, setNotes] = useState("");
  const [category, setCategory] = useState<Category>("Other Queries");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [submitted, setSubmitted] = useState(false);
  const [ticketId, setTicketId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const clientGroupApiId = groupId || user?.invid || 0;
      if (!clientGroupApiId) {
        throw new Error("Unable to identify your account. Please try again.");
      }

      const url = new URL("/api/support/create-ticket", getApiUrl());
      const response = await apiRequest("POST", url.toString(), {
        clientGroupApiId,
        subject: subject.trim(),
        notes: notes.trim() || undefined,
        clientId: user?.invid || undefined,
        priority,
        subType: category,
      });
      return response.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setSubmitted(true);
        setTicketId(data.ticketId || null);
        setErrorMsg("");
      } else {
        setErrorMsg(data.message || "Failed to create ticket");
      }
    },
    onError: (err: any) => {
      setErrorMsg(err?.message || "Something went wrong. Please try again.");
    },
  });

  const handleSubmit = () => {
    setErrorMsg("");
    if (!subject.trim()) {
      setErrorMsg("Please enter a subject for your ticket");
      return;
    }
    mutation.mutate();
  };

  const handleNewTicket = () => {
    setSubject("");
    setNotes("");
    setCategory("Other Queries");
    setPriority("MEDIUM");
    setSubmitted(false);
    setTicketId(null);
    setErrorMsg("");
  };

  if (submitted) {
    return (
      <View style={[styles.container, { paddingTop: headerHeight + Spacing.lg }]}>
        <View style={[styles.successCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <View style={[styles.successIconCircle, { backgroundColor: "#22C55E20" }]}>
            <Feather name="check-circle" size={48} color="#22C55E" />
          </View>
          <ThemedText style={[styles.successTitle, { color: theme.text }]}>
            Ticket Raised
          </ThemedText>
          <ThemedText style={[styles.successSubtitle, { color: theme.textSecondary }]}>
            Your support ticket has been submitted. Our team will get back to you shortly.
          </ThemedText>
          {ticketId ? (
            <View style={[styles.ticketIdBadge, { backgroundColor: theme.primary + "15" }]}>
              <ThemedText style={[styles.ticketIdText, { color: theme.primary }]}>
                Ticket #{ticketId}
              </ThemedText>
            </View>
          ) : null}
          <View style={styles.successActions}>
            <Pressable
              style={({ pressed }) => [styles.actionBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 }]}
              onPress={handleNewTicket}
            >
              <Feather name="plus" size={18} color="#FFF" />
              <ThemedText style={styles.actionBtnText}>New Ticket</ThemedText>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.actionBtnOutline, { borderColor: theme.border, opacity: pressed ? 0.7 : 1 }]}
              onPress={() => navigation.goBack()}
            >
              <ThemedText style={[styles.actionBtnOutlineText, { color: theme.text }]}>Done</ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={{ paddingTop: headerHeight + Spacing.md, paddingBottom: insets.bottom + Spacing.xl * 2 }}
      keyboardShouldPersistTaps="handled"
    >
      {errorMsg ? (
        <View style={[styles.errorBox, { backgroundColor: "#E6394610", borderColor: "#E63946" }]}>
          <Feather name="alert-circle" size={16} color="#E63946" />
          <ThemedText style={styles.errorText}>{errorMsg}</ThemedText>
        </View>
      ) : null}

      <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <ThemedText style={[styles.label, { color: theme.text }]}>Subject</ThemedText>
        <TextInput
          style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
          value={subject}
          onChangeText={setSubject}
          placeholder="Brief description of your issue"
          placeholderTextColor={theme.textTertiary}
          maxLength={100}
          testID="input-ticket-subject"
        />

        <ThemedText style={[styles.label, { color: theme.text, marginTop: Spacing.lg }]}>Details</ThemedText>
        <TextInput
          style={[styles.input, styles.textArea, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}
          value={notes}
          onChangeText={setNotes}
          placeholder="Describe the issue in detail (optional)"
          placeholderTextColor={theme.textTertiary}
          multiline
          numberOfLines={5}
          textAlignVertical="top"
          maxLength={1000}
          testID="input-ticket-notes"
        />

        <ThemedText style={[styles.label, { color: theme.text, marginTop: Spacing.lg }]}>Category</ThemedText>
        <View style={styles.chipRow}>
          {CATEGORIES.map((cat) => {
            const isActive = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: isActive ? theme.primary + "18" : theme.backgroundSecondary,
                    borderColor: isActive ? theme.primary : theme.border,
                  },
                ]}
                testID={`chip-category-${cat.toLowerCase()}`}
              >
                <ThemedText style={[styles.chipText, { color: isActive ? theme.primary : theme.textSecondary }]}>
                  {cat}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <ThemedText style={[styles.label, { color: theme.text, marginTop: Spacing.lg }]}>Priority</ThemedText>
        <View style={styles.chipRow}>
          {PRIORITIES.map((p) => {
            const isActive = priority === p;
            const priorityColors: Record<Priority, string> = {
              LOW: "#22C55E",
              MEDIUM: "#E5A525",
              HIGH: "#E63946",
            };
            const color = priorityColors[p];
            return (
              <Pressable
                key={p}
                onPress={() => setPriority(p)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: isActive ? color + "18" : theme.backgroundSecondary,
                    borderColor: isActive ? color : theme.border,
                  },
                ]}
                testID={`chip-priority-${p.toLowerCase()}`}
              >
                <ThemedText style={[styles.chipText, { color: isActive ? color : theme.textSecondary }]}>
                  {p.charAt(0) + p.slice(1).toLowerCase()}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [
          styles.submitBtn,
          { backgroundColor: theme.primary, opacity: pressed || mutation.isPending ? 0.8 : 1 },
        ]}
        onPress={handleSubmit}
        disabled={mutation.isPending}
        testID="button-submit-ticket"
      >
        {mutation.isPending ? (
          <ActivityIndicator size="small" color="#FFF" />
        ) : (
          <>
            <Feather name="send" size={18} color="#FFF" />
            <ThemedText style={styles.submitBtnText}>Submit Ticket</ThemedText>
          </>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.pagePadding,
  },
  card: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 10,
    fontSize: 15,
  },
  textArea: {
    minHeight: 110,
    paddingTop: 14,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "500",
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: Spacing.xl,
    paddingVertical: 16,
    borderRadius: BorderRadius.md,
  },
  submitBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "600",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 12,
    marginBottom: Spacing.md,
  },
  errorText: {
    color: "#E63946",
    fontSize: 13,
    flex: 1,
  },
  successCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: "center",
    marginTop: Spacing.xl,
  },
  successIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  successTitle: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: Spacing.lg,
  },
  ticketIdBadge: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: Spacing.lg,
  },
  ticketIdText: {
    fontSize: 14,
    fontWeight: "600",
  },
  successActions: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
  },
  actionBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontWeight: "600",
  },
  actionBtnOutline: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  actionBtnOutlineText: {
    fontSize: 15,
    fontWeight: "600",
  },
});

import React, { useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
  Switch,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { useAuth } from "@/contexts/AuthContext";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

type ClientDetailsParams = {
  hasPortfolio: boolean;
  clientData?: {
    invname?: string;
    invpan?: string;
    invemail?: string;
    invmobile?: string;
    invdob?: string;
    kycstat?: string;
  };
};

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ ClientDetailsLanding: ClientDetailsParams }, "ClientDetailsLanding">;
};

export default function ClientDetailsLandingScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { user, hasPortfolio } = useAuth();
  const clientData = route.params?.clientData || user;
  const portfolioStatus = route.params?.hasPortfolio ?? hasPortfolio;

  const [email, setEmail] = useState(clientData?.invemail || "");
  const [emailUpdates, setEmailUpdates] = useState(true);
  const [smsUpdates, setSmsUpdates] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const maskPAN = (pan?: string) => {
    if (!pan || pan.length < 4) return "XXXXXX****";
    return pan.substring(0, 4) + "XX" + pan.substring(pan.length - 2);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    
    try {
      // TODO: Call API to update client details if needed
      // For now, proceed to appropriate dashboard
      
      if (portfolioStatus) {
        navigation.reset({
          index: 0,
          routes: [{ name: "MainTabs" }],
        });
      } else {
        navigation.reset({
          index: 0,
          routes: [{ name: "NoAUMDashboard" }],
        });
      }
    } catch (error) {
      console.error("Failed to update details:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: "#0B0E11" }]}>
      <View
        style={[
          styles.header,
          { paddingTop: insets.top + Spacing.md },
        ]}
      >
        <ThemedText style={styles.headerTitle}>Confirm Your Details</ThemedText>
      </View>

      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={[styles.formContainer, { backgroundColor: "#FFFFFF" }]}>
          <ThemedText style={[styles.sectionTitle, { color: "#1E2329" }]}>
            Profile Information
          </ThemedText>
          <ThemedText style={[styles.sectionSubtitle, { color: "#848E9C" }]}>
            Please verify your details before continuing
          </ThemedText>

          {/* Read-only Fields */}
          <View style={styles.readOnlySection}>
            <View style={styles.fieldRow}>
              <ThemedText style={styles.fieldLabel}>Name</ThemedText>
              <ThemedText style={styles.fieldValue}>
                {clientData?.invname || user?.invname || "---"}
              </ThemedText>
            </View>

            <View style={styles.fieldRow}>
              <ThemedText style={styles.fieldLabel}>PAN</ThemedText>
              <ThemedText style={styles.fieldValue}>
                {maskPAN(clientData?.invpan || user?.invpan)}
              </ThemedText>
            </View>

            <View style={styles.fieldRow}>
              <ThemedText style={styles.fieldLabel}>Date of Birth</ThemedText>
              <ThemedText style={styles.fieldValue}>
                {clientData?.invdob || user?.invdob || "---"}
              </ThemedText>
            </View>

            <View style={styles.fieldRow}>
              <ThemedText style={styles.fieldLabel}>KYC Status</ThemedText>
              <View style={[
                styles.kycBadge,
                { backgroundColor: (clientData?.kycstat || user?.kycstat) === "Y" ? "#0ECB81" : "#F6465D" }
              ]}>
                <ThemedText style={styles.kycText}>
                  {(clientData?.kycstat || user?.kycstat) === "Y" ? "Verified" : "Pending"}
                </ThemedText>
              </View>
            </View>

            <View style={[styles.fieldRow, { borderBottomWidth: 0 }]}>
              <ThemedText style={styles.fieldLabel}>Mobile</ThemedText>
              <ThemedText style={styles.fieldValue}>
                +91 {clientData?.invmobile || user?.invmobile || "---"}
              </ThemedText>
            </View>
          </View>

          {/* Editable Fields */}
          <ThemedText style={[styles.sectionTitle, { color: "#1E2329", marginTop: Spacing.xl }]}>
            Email Address
          </ThemedText>
          <ThemedText style={[styles.sectionSubtitle, { color: "#848E9C" }]}>
            You can update your email address
          </ThemedText>

          <View style={styles.inputSection}>
            <ThemedText style={[styles.inputLabel, { color: "#848E9C" }]}>
              Email Address
            </ThemedText>
            <View style={[styles.inputContainer, { backgroundColor: "#F5F5F5" }]}>
              <Feather name="mail" size={20} color="#848E9C" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: "#1E2329" }]}
                placeholder="Enter your email"
                placeholderTextColor="#848E9C"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                testID="input-email"
              />
            </View>
          </View>


          {/* Communication Preferences */}
          <ThemedText style={[styles.sectionTitle, { color: "#1E2329", marginTop: Spacing.xl }]}>
            Communication Preferences
          </ThemedText>

          <View style={styles.preferenceRow}>
            <View style={styles.preferenceInfo}>
              <Feather name="mail" size={20} color="#1E2329" />
              <ThemedText style={styles.preferenceLabel}>Email Updates</ThemedText>
            </View>
            <Switch
              value={emailUpdates}
              onValueChange={setEmailUpdates}
              trackColor={{ false: "#E0E0E0", true: "#F0B90B" }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.preferenceRow}>
            <View style={styles.preferenceInfo}>
              <Feather name="message-square" size={20} color="#1E2329" />
              <ThemedText style={styles.preferenceLabel}>SMS Updates</ThemedText>
            </View>
            <Switch
              value={smsUpdates}
              onValueChange={setSmsUpdates}
              trackColor={{ false: "#E0E0E0", true: "#F0B90B" }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            style={[styles.submitButton, { backgroundColor: "#F0B90B" }]}
            onPress={handleSubmit}
            disabled={isSubmitting}
            testID="button-submit"
          >
            {isSubmitting ? (
              <ActivityIndicator color="#1E2329" />
            ) : (
              <ThemedText style={styles.submitButtonText}>
                Confirm & Continue
              </ThemedText>
            )}
          </Pressable>

          <ThemedText style={styles.complianceText}>
            AMFI Registered Mutual Fund Distributor
          </ThemedText>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#EAECEF",
    textAlign: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  formContainer: {
    flex: 1,
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["2xl"],
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  sectionSubtitle: {
    fontSize: 14,
    marginBottom: Spacing.lg,
  },
  readOnlySection: {
    backgroundColor: "#F8F9FA",
    borderRadius: BorderRadius.sm,
    padding: Spacing.lg,
  },
  fieldRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  fieldLabel: {
    fontSize: 14,
    color: "#848E9C",
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: "500",
    color: "#1E2329",
  },
  kycBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
  },
  kycText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#FFFFFF",
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    fontSize: 14,
    marginBottom: Spacing.sm,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.lg,
    height: 52,
  },
  inputIcon: {
    marginRight: Spacing.md,
  },
  countryCode: {
    fontSize: 16,
    color: "#1E2329",
    marginRight: Spacing.md,
    fontWeight: "500",
  },
  input: {
    flex: 1,
    fontSize: 16,
    height: "100%",
  },
  preferenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  preferenceInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  preferenceLabel: {
    fontSize: 15,
    color: "#1E2329",
  },
  submitButton: {
    height: 52,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing["2xl"],
  },
  submitButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1E2329",
  },
  complianceText: {
    fontSize: 12,
    color: "#848E9C",
    textAlign: "center",
    marginTop: Spacing.xl,
  },
});

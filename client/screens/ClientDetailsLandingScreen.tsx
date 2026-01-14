import React, { useState, useMemo } from "react";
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
import { getApiUrl } from "@/lib/query-client";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";

type ClientDetailsParams = {
  hasPortfolio: boolean;
  clientData?: {
    invid?: number;
    invname?: string;
    invpan?: string;
    invemail?: string;
    invmobile?: string;
    invdob?: string;
    kycstat?: string;
    usr?: string;
    pwd?: string;
  };
};

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<{ ClientDetailsLanding: ClientDetailsParams }, "ClientDetailsLanding">;
};

const isFieldEditable = (value?: string): boolean => {
  if (!value || value.trim() === "" || value.trim() === "-") {
    return true;
  }
  return false;
};

const maskPAN = (pan?: string) => {
  if (!pan || pan.length < 10 || pan === "-") return "";
  return pan.substring(0, 5) + "XXX" + pan.substring(pan.length - 2);
};

export default function ClientDetailsLandingScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { user, hasPortfolio, setHasPortfolio } = useAuth();
  const clientData = route.params?.clientData || user;
  const portfolioStatus = route.params?.hasPortfolio ?? hasPortfolio;

  const [name, setName] = useState(clientData?.invname || "");
  const [pan, setPan] = useState(clientData?.invpan || "");
  const [email, setEmail] = useState(clientData?.invemail || "");
  const [mobile, setMobile] = useState(clientData?.invmobile || "");
  const [dob, setDob] = useState(clientData?.invdob || "");
  const [emailUpdates, setEmailUpdates] = useState(true);
  const [smsUpdates, setSmsUpdates] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEmailEditing, setIsEmailEditing] = useState(false);

  const editableFields = useMemo(() => ({
    name: isFieldEditable(clientData?.invname),
    pan: isFieldEditable(clientData?.invpan),
    email: isFieldEditable(clientData?.invemail),
    mobile: isFieldEditable(clientData?.invmobile),
    dob: isFieldEditable(clientData?.invdob),
  }), [clientData]);

  const hasEditableFields = Object.values(editableFields).some(Boolean) || isEmailEditing;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    
    try {
      const usr = clientData?.usr || user?.usr || "";
      const pwd = clientData?.pwd || user?.pwd || "";

      if (hasEditableFields) {
        const apiUrl = new URL("/api/investor/update", getApiUrl());
        const response = await fetch(apiUrl.toString(), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            invid: clientData?.invid || user?.invid,
            invname: editableFields.name ? name : undefined,
            invpan: editableFields.pan ? pan : undefined,
            invemail: (editableFields.email || isEmailEditing) ? email : undefined,
            invmobile: editableFields.mobile ? mobile : undefined,
            invdob: editableFields.dob ? dob : undefined,
          }),
        });
        
        const data = await response.json();
        if (!data.success) {
          console.error("Failed to update investor:", data.message);
        }
      }

      const apiUrl = new URL("/api/portfolio", getApiUrl());
      apiUrl.searchParams.set("usr", usr);
      apiUrl.searchParams.set("pwd", pwd);
      
      const portfolioResponse = await fetch(apiUrl.toString());
      const portfolioData = await portfolioResponse.json();
      
      const userHasPortfolio = portfolioData.success && portfolioData.holdings && portfolioData.holdings.length > 0;
      setHasPortfolio(userHasPortfolio);
      
      if (userHasPortfolio) {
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
      console.error("Failed to process:", error);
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
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderField = (
    label: string,
    value: string,
    setValue: (val: string) => void,
    isEditable: boolean,
    options?: {
      keyboardType?: "default" | "email-address" | "phone-pad";
      placeholder?: string;
      maxLength?: number;
      autoCapitalize?: "none" | "sentences" | "words" | "characters";
      testID?: string;
      displayValue?: string;
      showEditIcon?: boolean;
      onEditPress?: () => void;
    }
  ) => {
    if (isEditable) {
      return (
        <View style={styles.fieldContainer}>
          <ThemedText style={styles.fieldLabel}>{label}</ThemedText>
          <View style={[styles.inputContainer, { backgroundColor: "#FFFFFF", borderColor: "#C4C4C4" }]}>
            <TextInput
              style={[styles.input, { color: "#1E2329" }]}
              placeholder={options?.placeholder || `Enter ${label.toLowerCase()}`}
              placeholderTextColor="#848E9C"
              value={value}
              onChangeText={setValue}
              keyboardType={options?.keyboardType || "default"}
              autoCapitalize={options?.autoCapitalize || "words"}
              maxLength={options?.maxLength}
              testID={options?.testID}
            />
            <Feather name="edit-2" size={16} color="#F0B90B" />
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.fieldRow, { borderBottomColor: "#E5E5E5" }]}>
        <ThemedText style={[styles.fieldLabel, { color: "#848E9C" }]}>{label}</ThemedText>
        <View style={styles.fieldValueRow}>
          <ThemedText style={[styles.fieldValue, { color: "#1E2329" }]}>
            {options?.displayValue || value || "---"}
          </ThemedText>
          {options?.showEditIcon ? (
            <Pressable onPress={options?.onEditPress} style={styles.editIconButton}>
              <Feather name="edit-2" size={14} color="#F0B90B" />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: "#FFFFFF" }]}>
      <View style={[styles.header, { paddingTop: insets.top + 50 }]}>
        <ThemedText style={[styles.headerTitle, { color: "#1E2329" }]}>Confirm Your Details</ThemedText>
        <ThemedText style={[styles.headerSubtitle, { color: "#848E9C" }]}>
          Please verify your information before continuing
        </ThemedText>
      </View>

      <KeyboardAwareScrollViewCompat
        style={styles.scrollView}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + Spacing.xl },
        ]}
      >
        <View style={[styles.card, { backgroundColor: "#F8F9FA", borderWidth: 1, borderColor: "#E5E5E5" }]}>
          <ThemedText style={[styles.sectionTitle, { color: "#1E2329" }]}>Profile Information</ThemedText>

          {renderField("Name", name, setName, editableFields.name, {
            placeholder: "Enter your full name",
            testID: "input-name",
          })}

          {renderField("PAN", pan, setPan, editableFields.pan, {
            placeholder: "Enter PAN (e.g., AGWPK1234M)",
            maxLength: 10,
            autoCapitalize: "characters",
            testID: "input-pan",
            displayValue: maskPAN(clientData?.invpan),
          })}

          {renderField("Date of Birth", dob, setDob, editableFields.dob, {
            placeholder: "DD-MMM-YYYY",
            testID: "input-dob",
          })}

          {renderField("Mobile", mobile, setMobile, editableFields.mobile, {
            keyboardType: "phone-pad",
            placeholder: "10-digit mobile number",
            maxLength: 10,
            testID: "input-mobile",
            displayValue: clientData?.invmobile ? `+91 ${clientData.invmobile}` : undefined,
          })}

          {renderField("Email", email, setEmail, editableFields.email || isEmailEditing, {
            keyboardType: "email-address",
            placeholder: "Enter email address",
            autoCapitalize: "none",
            testID: "input-email",
            showEditIcon: !editableFields.email && !isEmailEditing,
            onEditPress: () => setIsEmailEditing(true),
          })}
        </View>

        <View style={[styles.card, { backgroundColor: "#F8F9FA", borderWidth: 1, borderColor: "#E5E5E5" }]}>
          <ThemedText style={[styles.sectionTitle, { color: "#1E2329" }]}>Communication Preferences</ThemedText>

          <View style={[styles.preferenceRow, { borderBottomColor: "#E5E5E5" }]}>
            <View style={styles.preferenceInfo}>
              <Feather name="mail" size={18} color="#1E2329" />
              <ThemedText style={[styles.preferenceLabel, { color: "#1E2329" }]}>Email Updates</ThemedText>
            </View>
            <Switch
              value={emailUpdates}
              onValueChange={setEmailUpdates}
              trackColor={{ false: "#C4C4C4", true: "#0A4D68" }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.preferenceRow, { borderBottomWidth: 0 }]}>
            <View style={styles.preferenceInfo}>
              <Feather name="message-square" size={18} color="#1E2329" />
              <ThemedText style={[styles.preferenceLabel, { color: "#1E2329" }]}>SMS Updates</ThemedText>
            </View>
            <Switch
              value={smsUpdates}
              onValueChange={setSmsUpdates}
              trackColor={{ false: "#C4C4C4", true: "#0A4D68" }}
              thumbColor="#FFFFFF"
            />
          </View>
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
    paddingBottom: Spacing.lg,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#1E2329",
    textAlign: "center",
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#848E9C",
    textAlign: "center",
    marginTop: Spacing.xs,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.lg,
  },
  card: {
    borderRadius: BorderRadius.md,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1E2329",
    marginBottom: Spacing.lg,
  },
  fieldContainer: {
    marginBottom: Spacing.lg,
  },
  fieldRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5E5",
  },
  fieldLabel: {
    fontSize: 14,
    color: "#848E9C",
    marginBottom: Spacing.xs,
  },
  fieldValue: {
    fontSize: 15,
    fontWeight: "500",
    color: "#1E2329",
  },
  fieldValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  editIconButton: {
    padding: 4,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    height: 48,
    borderWidth: 1,
    borderColor: "#C4C4C4",
  },
  input: {
    flex: 1,
    fontSize: 15,
    height: "100%",
  },
  preferenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5E5",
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
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.md,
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

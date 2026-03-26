import { View, ScrollView, StyleSheet, Pressable, ActivityIndicator, TextInput, Linking, Modal, Animated } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useRef } from "react";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { useThemeContext } from "@/contexts/ThemeContext";
import { getApiUrl } from "@/lib/query-client";
import { AccountsStackParamList } from "@/navigation/AccountsStackNavigator";

interface MenuItemProps {
  icon: keyof typeof Feather.glyphMap;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  danger?: boolean;
}

function MenuItem({ icon, title, subtitle, onPress, danger }: MenuItemProps) {
  const { theme } = useTheme();
  const textColor = danger ? theme.danger : theme.text;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuItem,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={[styles.menuIconContainer, { backgroundColor: danger ? theme.danger + "20" : theme.backgroundSecondary }]}>
        <Feather name={icon} size={20} color={danger ? theme.danger : theme.primary} />
      </View>
      <View style={styles.menuContent}>
        <ThemedText style={[styles.menuTitle, { color: textColor }]}>{title}</ThemedText>
        {subtitle ? (
          <ThemedText style={[styles.menuSubtitle, { color: theme.textSecondary }]}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      <Feather name="chevron-right" size={20} color={theme.textTertiary} />
    </Pressable>
  );
}

function MenuSection({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={styles.menuSection}>
      <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        {title}
      </ThemedText>
      <View style={[styles.menuCard, { backgroundColor: theme.cardBackground }]}>
        {children}
      </View>
    </View>
  );
}

type ThemeMode = "system" | "light" | "dark";
const themeModes: { key: ThemeMode; label: string; icon: keyof typeof Feather.glyphMap }[] = [
  { key: "light", label: "Light", icon: "sun" },
  { key: "dark", label: "Dark", icon: "moon" },
  { key: "system", label: "System", icon: "smartphone" },
];

function AppearanceSection() {
  const { theme } = useTheme();
  const { themeMode, setThemeMode } = useThemeContext();

  return (
    <View style={styles.menuSection}>
      <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
        Appearance
      </ThemedText>
      <View style={[styles.menuCard, { backgroundColor: theme.cardBackground }]}>
        <View style={styles.themeToggleRow}>
          {themeModes.map((mode) => {
            const isActive = themeMode === mode.key;
            return (
              <Pressable
                key={mode.key}
                onPress={() => setThemeMode(mode.key)}
                style={[
                  styles.themeOption,
                  {
                    backgroundColor: isActive ? theme.primary : theme.backgroundSecondary,
                    borderColor: isActive ? theme.primary : theme.border,
                  },
                ]}
              >
                <Feather
                  name={mode.icon}
                  size={18}
                  color={isActive ? "#FFFFFF" : theme.textSecondary}
                />
                <ThemedText
                  style={[
                    styles.themeOptionLabel,
                    { color: isActive ? "#FFFFFF" : theme.text },
                  ]}
                >
                  {mode.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

interface ProfileFieldProps {
  label: string;
  value: string;
  editable?: boolean;
  isEditing: boolean;
  onChangeText?: (text: string) => void;
  placeholder?: string;
}

function ProfileField({ label, value, editable = true, isEditing, onChangeText, placeholder }: ProfileFieldProps) {
  const { theme } = useTheme();
  const displayValue = value && value !== "-" ? value : "";
  
  return (
    <View style={styles.profileFieldContainer}>
      <ThemedText style={[styles.profileFieldLabel, { color: theme.textSecondary }]}>
        {label}
      </ThemedText>
      {isEditing && editable ? (
        <TextInput
          style={[
            styles.profileFieldInput,
            { 
              color: theme.text, 
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
            }
          ]}
          value={displayValue}
          onChangeText={onChangeText}
          placeholder={placeholder || label}
          placeholderTextColor={theme.textTertiary}
        />
      ) : (
        <ThemedText style={[styles.profileFieldValue, { color: theme.text }]}>
          {displayValue || "---"}
        </ThemedText>
      )}
    </View>
  );
}

export default function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigation = useNavigation<NativeStackNavigationProp<AccountsStackParamList>>();
  
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    pan: "",
    dob: "",
    gender: "",
    add1: "",
    add2: "",
    add3: "",
    city: "",
    state: "",
    pincode: "",
    mobile: "",
    joiningDate: "",
  });
  const [errorMessage, setErrorMessage] = useState("");
  const [showDisclaimer, setShowDisclaimer] = useState(false);
  const [showContactUs, setShowContactUs] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.5, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // Fetch investor details from getinvestordetails API
  const { data: detailsData, isLoading, refetch } = useQuery({
    queryKey: ['/api/investor/details', user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/investor/details", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch profile details");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches investor details for 24 hours
  });

  // Initialize form data when details are loaded
  useEffect(() => {
    if (detailsData?.details) {
      const d = detailsData.details;
      setFormData({
        name: d.name || "",
        email: d.email || "",
        pan: d.pan || "",
        dob: d.dob || "",
        gender: d.gender || "",
        add1: d.add1 || "",
        add2: d.add2 || "",
        add3: d.add3 || "",
        city: d.city || "",
        state: d.state || "",
        pincode: d.pincode || "",
        mobile: d.mobile || "",
        joiningDate: d.joiningDate || "",
      });
    }
  }, [detailsData]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const baseUrl = getApiUrl();
      const response = await fetch(`${baseUrl}/api/investor/update`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invid: user?.invid,
          usr: user?.usr,
          pwd: user?.pwd,
          invname: data.name,
          invemail: data.email,
          invpan: data.pan,
          invdob: data.dob,
          gender: data.gender,
          add1: data.add1,
          add2: data.add2,
          add3: data.add3,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
        }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to update profile");
      }
      return response.json();
    },
    onSuccess: () => {
      setIsEditing(false);
      setErrorMessage("");
      // Invalidate and refetch details
      queryClient.invalidateQueries({ queryKey: ['/api/investor/details'] });
      refetch();
    },
    onError: (error: Error) => {
      setErrorMessage(error.message);
    },
  });

  const handleLogout = async () => {
    await logout();
  };

  const handleEdit = () => {
    setIsEditing(true);
    setErrorMessage("");
  };

  const handleCancel = () => {
    setIsEditing(false);
    setErrorMessage("");
    // Reset form data to original values
    if (detailsData?.details) {
      const d = detailsData.details;
      setFormData({
        name: d.name || "",
        email: d.email || "",
        pan: d.pan || "",
        dob: d.dob || "",
        gender: d.gender || "",
        add1: d.add1 || "",
        add2: d.add2 || "",
        add3: d.add3 || "",
        city: d.city || "",
        state: d.state || "",
        pincode: d.pincode || "",
        mobile: d.mobile || "",
        joiningDate: d.joiningDate || "",
      });
    }
  };

  const handleSave = () => {
    updateMutation.mutate(formData);
  };

  const updateField = (field: keyof typeof formData) => (value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: Spacing.xl,
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.profileCard, { backgroundColor: theme.cardBackground }]}>
        <View style={[styles.avatar, { backgroundColor: theme.primary }]}>
          <ThemedText style={{ color: theme.buttonText, fontSize: 24, fontWeight: '700' }}>
            {formData.name ? getInitials(formData.name) : 'U'}
          </ThemedText>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.profileInfo}>
            <ThemedText style={[styles.profileName, { color: theme.text }]}>
              {formData.name || user?.invname || 'Guest User'}
            </ThemedText>
            <ThemedText style={[styles.profileEmail, { color: theme.textSecondary }]}>
              {formData.email || user?.usr || 'Sign in to access your account'}
            </ThemedText>
            {formData.joiningDate ? (
              <ThemedText style={[styles.joiningDate, { color: theme.textTertiary }]}>
                Member since {formData.joiningDate}
              </ThemedText>
            ) : null}
          </View>
        </View>
        <Pressable
          style={({ pressed }) => ({ alignItems: "center", opacity: pressed ? 0.6 : 1, paddingLeft: 8 })}
          onPress={() => navigation.navigate("ReferUs")}
        >
          <Animated.View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#00C896", alignItems: "center", justifyContent: "center", opacity: pulseAnim }}>
            <Feather name="gift" size={20} color="#FFFFFF" />
          </Animated.View>
          <ThemedText style={{ fontSize: 10, fontWeight: "700", color: "#00C896", marginTop: 4 }}>Refer Us</ThemedText>
        </Pressable>
      </View>

      <View style={styles.menuSection}>
        <Pressable
          style={styles.sectionHeader}
          onPress={() => { if (!isEditing) setShowProfile(!showProfile); }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Feather name={showProfile ? "chevron-up" : "chevron-down"} size={16} color={theme.textSecondary} />
            <ThemedText style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              PROFILE DETAILS
            </ThemedText>
          </View>
          {showProfile && !isEditing ? (
            <Pressable
              onPress={handleEdit}
              style={[styles.editButton, { backgroundColor: theme.primary + "15" }]}
            >
              <Feather name="edit-2" size={14} color={theme.primary} />
              <ThemedText style={[styles.editButtonText, { color: theme.primary }]}>
                Edit
              </ThemedText>
            </Pressable>
          ) : null}
          {isEditing ? (
            <View style={styles.actionButtons}>
              <Pressable
                onPress={handleCancel}
                style={[styles.cancelButton, { borderColor: theme.border }]}
              >
                <ThemedText style={[styles.cancelButtonText, { color: theme.textSecondary }]}>
                  Cancel
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={updateMutation.isPending}
                style={[styles.saveButton, { backgroundColor: theme.primary }]}
              >
                {updateMutation.isPending ? (
                  <ActivityIndicator size="small" color={theme.buttonText} />
                ) : (
                  <ThemedText style={[styles.saveButtonText, { color: theme.buttonText }]}>
                    Save
                  </ThemedText>
                )}
              </Pressable>
            </View>
          ) : null}
        </Pressable>

        {showProfile || isEditing ? (
          <>
            {errorMessage ? (
              <View style={[styles.errorBox, { backgroundColor: theme.danger + "15", borderColor: theme.danger }]}>
                <Feather name="alert-circle" size={16} color={theme.danger} />
                <ThemedText style={[styles.errorText, { color: theme.danger }]}>
                  {errorMessage}
                </ThemedText>
              </View>
            ) : null}
            
            <View style={[styles.detailsCard, { backgroundColor: theme.cardBackground }]}>
              {isLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator color={theme.primary} />
                  <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
                    Loading profile...
                  </ThemedText>
                </View>
              ) : (
                <>
                  <ProfileField
                    label="Full Name"
                    value={formData.name}
                    isEditing={isEditing}
                    onChangeText={updateField("name")}
                  />
                  <ProfileField
                    label="Email"
                    value={formData.email}
                    isEditing={isEditing}
                    onChangeText={updateField("email")}
                  />
                  <ProfileField
                    label="Mobile"
                    value={formData.mobile}
                    isEditing={isEditing}
                    editable={false}
                  />
                  <ProfileField
                    label="PAN"
                    value={formData.pan}
                    isEditing={isEditing}
                    onChangeText={updateField("pan")}
                  />
                  <ProfileField
                    label="Date of Birth"
                    value={formData.dob}
                    isEditing={isEditing}
                    onChangeText={updateField("dob")}
                    placeholder="DD-MMM-YYYY"
                  />
                  <ProfileField
                    label="Gender"
                    value={formData.gender}
                    isEditing={isEditing}
                    onChangeText={updateField("gender")}
                    placeholder="M or F"
                  />
                  {isEditing ? (
                    <>
                      <ProfileField
                        label="Address Line 1"
                        value={formData.add1}
                        isEditing={isEditing}
                        onChangeText={updateField("add1")}
                      />
                      <ProfileField
                        label="Address Line 2"
                        value={formData.add2}
                        isEditing={isEditing}
                        onChangeText={updateField("add2")}
                      />
                      <ProfileField
                        label="Address Line 3"
                        value={formData.add3}
                        isEditing={isEditing}
                        onChangeText={updateField("add3")}
                      />
                      <ProfileField
                        label="City"
                        value={formData.city}
                        isEditing={isEditing}
                        onChangeText={updateField("city")}
                      />
                      <ProfileField
                        label="State"
                        value={formData.state}
                        isEditing={isEditing}
                        onChangeText={updateField("state")}
                      />
                      <ProfileField
                        label="Pincode"
                        value={formData.pincode}
                        isEditing={isEditing}
                        onChangeText={updateField("pincode")}
                      />
                    </>
                  ) : (
                    <View style={{ borderBottomWidth: 1, borderBottomColor: "#E2E8F0", paddingVertical: 12 }}>
                      <ThemedText style={{ fontSize: 13, color: "#64748B", marginBottom: 4 }}>Address</ThemedText>
                      <ThemedText style={{ fontSize: 15, fontWeight: "600" }}>
                        {[formData.add1, formData.add2, formData.add3]
                          .filter(v => v && v !== "---")
                          .join(", ") || "---"}
                      </ThemedText>
                      <ThemedText style={{ fontSize: 14, marginTop: 2 }}>
                        {[formData.city, formData.state]
                          .filter(v => v && v !== "---")
                          .join(", ")}{formData.pincode && formData.pincode !== "---" ? ` - ${formData.pincode}` : ""}
                      </ThemedText>
                    </View>
                  )}
                </>
              )}
            </View>
          </>
        ) : null}
      </View>

      <MenuSection title="Account">
        <MenuItem 
          icon="briefcase" 
          title="MF Trading Acc(s)" 
          subtitle="Manage trading accounts" 
          onPress={() => navigation.navigate("TradingAccounts")}
        />
      </MenuSection>

      <MenuSection title="Security">
        <MenuItem 
          icon="key" 
          title="Change Password" 
          subtitle="Update your login password" 
          onPress={() => navigation.navigate("ChangePassword")}
        />
      </MenuSection>

      <MenuSection title="Support">
        <MenuItem icon="life-buoy" title="Raise a Ticket" subtitle="Contact us or report an issue" onPress={() => setShowContactUs(true)} />
        <MenuItem icon="user-check" title="Grievance Officer" subtitle="Team DFS | Ph: 01294318844 | Email: durgafinplan@gmail.com" />
      </MenuSection>

      <View style={[styles.menuCard, { backgroundColor: theme.cardBackground, marginTop: Spacing.xl }]}>
        <MenuItem icon="log-out" title="Sign Out" danger onPress={handleLogout} />
        <Pressable
          style={({ pressed }) => [styles.moreBtn, { opacity: pressed ? 0.85 : 1, borderTopColor: theme.border, backgroundColor: theme.primary + "0A" }]}
          onPress={() => setShowMore((prev) => !prev)}
        >
          <Feather name={showMore ? "chevron-up" : "chevron-down"} size={18} color={theme.primary} />
          <ThemedText style={[styles.moreBtnText, { color: theme.primary }]}>More</ThemedText>
        </Pressable>
        {showMore ? (
          <View>
            <MenuItem icon="file-text" title="Terms & Privacy" onPress={() => Linking.openURL("https://portfolio.honeymoneydhani.com/finnsys/app/privacy.php")} />
            <MenuItem icon="alert-circle" title="Disclaimer" subtitle="Important notices" onPress={() => setShowDisclaimer(true)} />
            <MenuItem icon="book-open" title="Disclosures" subtitle="Regulatory information" onPress={() => Linking.openURL("https://www.honeymoneydhani.com/disclosure")} />
            <Pressable
              style={({ pressed }) => [styles.deleteAccountBtn, { opacity: pressed ? 0.7 : 1, borderTopColor: theme.border }]}
              onPress={() => {
                const userName = user?.invname || "User";
                const subject = encodeURIComponent("Pl delete my Accounts with DFS immediately");
                const body = encodeURIComponent(`Dear Sir,\n\nKindly help me to uninstall the Durga Financial Services mobile app.\n\nThanks and Regards,\n${userName}`);
                Linking.openURL(`mailto:durgafinplan@gmail.com?subject=${subject}&body=${body}`);
              }}
            >
              <Feather name="trash-2" size={14} color="#DC3545" />
              <ThemedText style={styles.deleteAccountText}>Delete Account</ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>

      <AppearanceSection />

      <Modal
        visible={showDisclaimer}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDisclaimer(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowDisclaimer(false)}>
          <View style={[styles.disclaimerModal, { backgroundColor: theme.cardBackground }]}>
            <View style={styles.disclaimerHeader}>
              <Feather name="alert-circle" size={22} color="#E5A525" />
              <ThemedText style={[styles.disclaimerTitle, { color: theme.text }]}>Disclaimer</ThemedText>
              <Pressable onPress={() => setShowDisclaimer(false)} hitSlop={8}>
                <Feather name="x" size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
            <ScrollView style={styles.disclaimerScroll} showsVerticalScrollIndicator={false}>
              <ThemedText style={[styles.disclaimerText, { color: theme.textSecondary }]}>
                Mutual Fund investments are subject to market risks, read all scheme related documents carefully. The NAVs of the schemes may go up or down depending upon the factors and forces affecting the securities market including the fluctuations in the interest rates. The past performance of the mutual funds is not necessarily indicative of future performance of the schemes. The Mutual Fund is not guaranteeing or assuring any dividend under any of the schemes and the same is subject to the availability and adequacy of distributable surplus. Investors are requested to review the prospectus carefully and obtain expert professional advice with regard to specific legal, tax and financial implications of the investment/participation in the scheme.
              </ThemedText>
            </ScrollView>
            <Pressable
              style={({ pressed }) => [styles.disclaimerCloseBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
              onPress={() => setShowDisclaimer(false)}
            >
              <ThemedText style={styles.disclaimerCloseBtnText}>I Understand</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
      <Modal
        visible={showContactUs}
        transparent
        animationType="fade"
        onRequestClose={() => setShowContactUs(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowContactUs(false)}>
          <View style={[styles.disclaimerModal, { backgroundColor: theme.cardBackground }]}>
            <View style={[styles.disclaimerHeader, { justifyContent: "flex-end" }]}>
              <Pressable onPress={() => setShowContactUs(false)} hitSlop={8}>
                <Feather name="x" size={22} color={theme.textSecondary} />
              </Pressable>
            </View>
            <View style={styles.contactModalBody}>
              <View style={styles.contactModalRow}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Company</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: theme.text }]}>Durga Financial Services Pvt. Ltd</ThemedText>
              </View>
              <View style={styles.contactModalRow}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Address</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: theme.text }]}>G 15 Ground Floor, Vardhman Mall{"\n"}Sector 19, Faridabad, Haryana 121002</ThemedText>
              </View>
              <View style={styles.contactModalRow}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Contact</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: theme.text }]}>Team DFS</ThemedText>
              </View>
              <Pressable style={styles.contactModalRow} onPress={() => Linking.openURL("tel:01294318844")}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Phone</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: "#0A4D68" }]}>01294318844</ThemedText>
              </Pressable>
              <Pressable style={styles.contactModalRow} onPress={() => Linking.openURL("mailto:durgafinplan@gmail.com")}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Email</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: "#0A4D68" }]}>durgafinplan@gmail.com</ThemedText>
              </Pressable>
              <Pressable style={styles.contactModalRow} onPress={() => Linking.openURL("https://www.honeymoneydhani.com")}>
                <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>Website</ThemedText>
                <ThemedText style={[styles.contactDetail, { color: "#0A4D68" }]}>www.honeymoneydhani.com</ThemedText>
              </Pressable>
            </View>
            <Pressable
              style={({ pressed }) => [styles.disclaimerCloseBtn, { backgroundColor: theme.primary, opacity: pressed ? 0.8 : 1 }]}
              onPress={() => { setShowContactUs(false); navigation.navigate("SupportTicket"); }}
            >
              <ThemedText style={styles.disclaimerCloseBtnText}>Raise a Ticket</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.xl,
    gap: Spacing.md,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: "center",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    ...Typography.h3,
    marginBottom: 4,
  },
  profileEmail: {
    ...Typography.small,
  },
  joiningDate: {
    ...Typography.caption,
    marginTop: 4,
  },
  menuSection: {
    marginBottom: Spacing.xl,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  sectionTitle: {
    ...Typography.caption,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 0,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
    gap: Spacing.xs,
  },
  editButtonText: {
    ...Typography.small,
    fontWeight: "600",
  },
  actionButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  cancelButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
  },
  cancelButtonText: {
    ...Typography.small,
    fontWeight: "500",
  },
  saveButton: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.xs,
    minWidth: 60,
    alignItems: "center",
  },
  saveButtonText: {
    ...Typography.small,
    fontWeight: "600",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  errorText: {
    ...Typography.small,
    flex: 1,
  },
  menuCard: {
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  menuContent: {
    flex: 1,
    gap: 2,
  },
  menuTitle: {
    ...Typography.body,
    fontWeight: "500",
  },
  menuSubtitle: {
    ...Typography.caption,
  },
  detailsCard: {
    borderRadius: BorderRadius.sm,
    padding: Spacing.lg,
  },
  profileFieldContainer: {
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E5E5",
  },
  profileFieldLabel: {
    ...Typography.caption,
    marginBottom: Spacing.xs,
  },
  profileFieldValue: {
    ...Typography.body,
    fontWeight: "500",
  },
  profileFieldInput: {
    ...Typography.body,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.small,
  },
  moreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderTopWidth: 1,
    paddingVertical: Spacing.md,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  moreBtnText: {
    fontSize: 15,
    fontWeight: "600",
  },
  deleteAccountBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderTopWidth: 1,
    paddingVertical: Spacing.md,
  },
  deleteAccountText: {
    fontSize: 13,
    color: "#DC3545",
    fontWeight: "500",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  disclaimerModal: {
    width: "100%",
    maxHeight: "70%",
    borderRadius: BorderRadius.sm,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  disclaimerHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  disclaimerTitle: {
    ...Typography.h4,
    fontWeight: "700",
    flex: 1,
  },
  disclaimerScroll: {
    maxHeight: 300,
  },
  disclaimerText: {
    ...Typography.body,
    lineHeight: 22,
    textAlign: "justify",
  },
  disclaimerCloseBtn: {
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.xs,
    marginTop: Spacing.sm,
  },
  disclaimerCloseBtnText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 15,
  },
  contactModalBody: {
    gap: Spacing.md,
  },
  contactModalRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  contactLabel: {
    fontSize: 13,
    fontWeight: "600",
    width: 75,
  },
  contactDetail: {
    fontSize: 14,
    flex: 1,
  },
  themeToggleRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  themeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.xs,
    borderWidth: 1.5,
  },
  themeOptionLabel: {
    ...Typography.caption,
    fontWeight: "600",
  },
});

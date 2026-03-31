import React, { useState } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { Spacing, BorderRadius } from "@/constants/theme";
import { ThemedText } from "@/components/ThemedText";
import { apiRequest } from "@/lib/query-client";
import { useAuth } from "@/contexts/AuthContext";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import type { AuthStackParamList, InvestorUser } from "@/navigation/AuthStackNavigator";

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParamList, "InvestorSelection">;
  route: RouteProp<AuthStackParamList, "InvestorSelection">;
};

export default function InvestorSelectionScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { phoneNumber, otp, users } = route.params;
  const { login } = useAuth();
  const [selectedId, setSelectedId] = useState<number>(users.length > 0 ? users[0].invid : 0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleContinue = async () => {
    const selectedUser = users.find(u => u.invid === selectedId);
    if (!selectedUser) return;

    setIsLoading(true);
    setErrorMessage(null);
    
    try {
      const response = await apiRequest("POST", "/api/auth/verify-otp", {
        mobile: phoneNumber,
        otp: otp,
        invid: selectedUser.invid.toString(),
      });
      
      const data = await response.json();
      
      if (data.success && !data.multipleUsers && data.user) {
        const hasPortfolio = data.hasPortfolio !== false;
        await login(data.user, hasPortfolio);
        navigation.getParent()?.navigate("ClientDetailsLanding", {
          hasPortfolio,
          clientData: data.user,
        });
      } else {
        setErrorMessage("Unable to login. Please try again.");
      }
    } catch (error) {
      setErrorMessage("Unable to complete login. Please check your connection and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const renderInvestor = ({ item, index }: { item: InvestorUser; index: number }) => {
    const isSelected = selectedId === item.invid;
    
    return (
      <Pressable
        style={[
          styles.investorCard,
          { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: isSelected ? "#0A4D68" : "#E5E5E5" },
        ]}
        onPress={() => setSelectedId(item.invid)}
        disabled={isLoading}
      >
        <View style={[
          styles.radioOuter,
          { borderColor: isSelected ? "#0A4D68" : "#C4C4C4" }
        ]}>
          {isSelected ? (
            <View style={[styles.radioInner, { backgroundColor: "#0A4D68" }]} />
          ) : null}
        </View>
        <View style={[styles.avatarContainer, { backgroundColor: "#E8F4F8" }]}>
          <ThemedText style={[styles.avatarText, { color: "#0A4D68" }]}>
            {item.invname.charAt(0).toUpperCase()}
          </ThemedText>
        </View>
        <View style={styles.investorInfo}>
          <ThemedText style={[styles.investorName, { color: "#1E2329" }]}>
            {item.invname}
          </ThemedText>
          <ThemedText style={[styles.investorId, { color: "#848E9C" }]}>
            ID: {item.invid}
          </ThemedText>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: "#FFFFFF" }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 30,
            backgroundColor: "#FFFFFF",
          },
        ]}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={24} color="#1E2329" />
        </Pressable>
        <View style={styles.headerRight}>
          <Pressable
            style={styles.closeButton}
            onPress={() => navigation.popToTop()}
          >
            <Feather name="x" size={22} color="#1E2329" />
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.content,
          {
            backgroundColor: "#FFFFFF",
          },
        ]}
      >
        <ThemedText style={[styles.title, { color: "#1E2329" }]}>
          Select Your Profile
        </ThemedText>
        <ThemedText style={[styles.subtitle, { color: "#848E9C" }]}>
          Multiple profiles found linked to your mobile number. Please select the one you want to access.
        </ThemedText>

        <FlatList
          data={users}
          renderItem={renderInvestor}
          keyExtractor={(item) => item.invid.toString()}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        />
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
        {errorMessage ? (
          <View style={styles.errorContainer}>
            <Feather name="alert-circle" size={16} color="#E63946" />
            <ThemedText style={styles.errorText}>{errorMessage}</ThemedText>
          </View>
        ) : null}
        <Pressable
          style={[
            styles.continueButton,
            { backgroundColor: selectedId ? "#0A4D68" : "#E5E5E5" }
          ]}
          onPress={handleContinue}
          disabled={!selectedId || isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <ThemedText style={[styles.continueButtonText, { color: "#FFFFFF" }]}>
              Continue
            </ThemedText>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  backButton: {
    padding: Spacing.sm,
  },
  headerRight: {
    flexDirection: "row",
    gap: Spacing.lg,
  },
  closeButton: {
    padding: Spacing.sm,
  },
  content: {
    flex: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  title: {
    fontSize: 24,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: Spacing.xl,
  },
  listContainer: {
    gap: Spacing.md,
  },
  investorCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.md,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "700",
  },
  investorInfo: {
    flex: 1,
  },
  investorName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  investorId: {
    fontSize: 13,
  },
  footer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    borderTopWidth: 1,
    borderTopColor: "#E5E5E5",
  },
  continueButton: {
    height: 52,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  continueButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  errorText: {
    color: "#E63946",
    fontSize: 13,
    flex: 1,
    lineHeight: 18,
  },
});

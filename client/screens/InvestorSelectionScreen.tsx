import React, { useState } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  FlatList,
  ActivityIndicator,
  Alert,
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
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSelectInvestor = async (investor: InvestorUser) => {
    setSelectedId(investor.invid);
    setIsLoading(true);
    
    try {
      const response = await apiRequest("POST", "/api/auth/verify-otp", {
        mobile: phoneNumber,
        otp: otp,
        invid: investor.invid.toString(),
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
        Alert.alert("Error", "Unable to login. Please try again.");
      }
    } catch (error) {
      Alert.alert("Error", "Unable to complete login. Please try again.");
    } finally {
      setIsLoading(false);
      setSelectedId(null);
    }
  };

  const renderInvestor = ({ item }: { item: InvestorUser }) => {
    const isSelected = selectedId === item.invid;
    
    return (
      <Pressable
        style={[
          styles.investorCard,
          { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E5E5E5" },
          isSelected && { borderColor: "#F0B90B", borderWidth: 2 },
        ]}
        onPress={() => handleSelectInvestor(item)}
        disabled={isLoading}
      >
        <View style={[styles.avatarContainer, { backgroundColor: "#FEF7E0" }]}>
          <ThemedText style={[styles.avatarText, { color: "#F0B90B" }]}>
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
        {isSelected && isLoading ? (
          <ActivityIndicator color="#F0B90B" />
        ) : (
          <Feather name="chevron-right" size={24} color="#848E9C" />
        )}
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: "#0B0E11" }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + Spacing.md,
            backgroundColor: "#0B0E11",
          },
        ]}
      >
        <Pressable
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Feather name="arrow-left" size={24} color="#EAECEF" />
        </Pressable>
        <View style={styles.headerRight}>
          <Pressable
            style={styles.closeButton}
            onPress={() => navigation.popToTop()}
          >
            <Feather name="x" size={22} color="#EAECEF" />
          </Pressable>
        </View>
      </View>

      <View
        style={[
          styles.content,
          {
            backgroundColor: "#FFFFFF",
            paddingBottom: insets.bottom + Spacing.xl,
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
    borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing["3xl"],
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: Spacing["3xl"],
  },
  listContainer: {
    gap: Spacing.md,
  },
  investorCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.lg,
  },
  avatarText: {
    fontSize: 20,
    fontWeight: "700",
  },
  investorInfo: {
    flex: 1,
  },
  investorName: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  investorId: {
    fontSize: 13,
  },
});

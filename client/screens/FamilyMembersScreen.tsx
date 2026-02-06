import { View, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import { useAuth } from "@/contexts/AuthContext";
import { getApiUrl } from "@/lib/query-client";

interface FamilyMember {
  invid: number;
  invname: string;
  invpan: string;
  invdob: string;
  invemail: string;
  invmob: string;
}

function maskPAN(pan?: string): string {
  if (!pan || pan === "-" || pan.length < 10) return "---";
  return `${pan.slice(0, 4)}****${pan.slice(-2)}`;
}

function MemberCard({ member, isGroupHead }: { member: FamilyMember; isGroupHead?: boolean }) {
  const { theme } = useTheme();
  
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <View style={[styles.memberCard, { backgroundColor: theme.cardBackground }]}>
      <View style={[styles.memberAvatar, { backgroundColor: theme.primary }]}>
        <ThemedText style={{ color: theme.buttonText, fontSize: 18, fontWeight: '600' }}>
          {getInitials(member.invname)}
        </ThemedText>
      </View>
      <View style={styles.memberInfo}>
        <View style={styles.nameRow}>
          <ThemedText style={[styles.memberName, { color: theme.text }]}>
            {member.invname}
          </ThemedText>
          {isGroupHead ? (
            <View style={[styles.groupHeadBadge, { backgroundColor: theme.accent + "20" }]}>
              <ThemedText style={[styles.groupHeadText, { color: theme.accent }]}>
                Gr Head
              </ThemedText>
            </View>
          ) : null}
        </View>
        <View style={styles.memberDetails}>
          <View style={styles.detailRow}>
            <Feather name="credit-card" size={12} color={theme.textSecondary} />
            <ThemedText style={[styles.detailText, { color: theme.textSecondary }]}>
              {maskPAN(member.invpan)}
            </ThemedText>
          </View>
          <View style={styles.detailRow}>
            <Feather name="calendar" size={12} color={theme.textSecondary} />
            <ThemedText style={[styles.detailText, { color: theme.textSecondary }]}>
              {member.invdob || "---"}
            </ThemedText>
          </View>
        </View>
        <View style={styles.memberDetails}>
          <View style={styles.detailRow}>
            <Feather name="mail" size={12} color={theme.textSecondary} />
            <ThemedText style={[styles.detailText, { color: theme.textSecondary }]} numberOfLines={1}>
              {member.invemail || "---"}
            </ThemedText>
          </View>
        </View>
        <View style={styles.memberDetails}>
          <View style={styles.detailRow}>
            <Feather name="phone" size={12} color={theme.textSecondary} />
            <ThemedText style={[styles.detailText, { color: theme.textSecondary }]}>
              {member.invmob || "---"}
            </ThemedText>
          </View>
        </View>
      </View>
    </View>
  );
}

export default function FamilyMembersScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const { user } = useAuth();

  const { data: familyData, isLoading, error } = useQuery({
    queryKey: ['/api/family', user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) {
        throw new Error("User credentials not available");
      }
      const baseUrl = getApiUrl();
      const url = new URL("/api/family", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      const response = await fetch(url.toString());
      if (!response.ok) {
        throw new Error("Failed to fetch family members");
      }
      return response.json();
    },
    enabled: !!user?.usr && !!user?.pwd,
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches for 24 hours
  });

  const members: FamilyMember[] = familyData?.members || [];
  const groupName = familyData?.groupName || "Family Group";

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl,
        },
      ]}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <View style={[styles.headerCard, { backgroundColor: theme.cardBackground }]}>
        <View style={[styles.groupIcon, { backgroundColor: theme.primary + "15" }]}>
          <Feather name="users" size={24} color={theme.primary} />
        </View>
        <View style={styles.headerInfo}>
          <ThemedText style={[styles.groupName, { color: theme.text }]}>
            {groupName}
          </ThemedText>
          <ThemedText style={[styles.memberCount, { color: theme.textSecondary }]}>
            {members.length} {members.length === 1 ? "member" : "members"}
          </ThemedText>
        </View>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={theme.primary} size="large" />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading family members...
          </ThemedText>
        </View>
      ) : error ? (
        <View style={[styles.emptyContainer, { backgroundColor: theme.cardBackground }]}>
          <Feather name="users" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No family members to show
          </ThemedText>
        </View>
      ) : members.length === 0 ? (
        <View style={[styles.emptyContainer, { backgroundColor: theme.cardBackground }]}>
          <Feather name="users" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyText, { color: theme.textSecondary }]}>
            No family members found
          </ThemedText>
        </View>
      ) : (
        <View style={styles.membersList}>
          {members.map((member) => (
            <MemberCard 
              key={member.invid} 
              member={member} 
              isGroupHead={member.invname === groupName}
            />
          ))}
        </View>
      )}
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
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  groupIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  headerInfo: {
    flex: 1,
  },
  groupName: {
    ...Typography.h3,
    marginBottom: 2,
  },
  memberCount: {
    ...Typography.small,
  },
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl * 2,
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.body,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.md,
  },
  errorText: {
    ...Typography.body,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl * 2,
    borderRadius: BorderRadius.sm,
    gap: Spacing.md,
  },
  emptyText: {
    ...Typography.body,
  },
  membersList: {
    gap: Spacing.md,
  },
  memberCard: {
    flexDirection: "row",
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    gap: Spacing.md,
  },
  memberAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  memberInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: 4,
  },
  memberName: {
    ...Typography.body,
    fontWeight: "600",
  },
  groupHeadBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.xs,
  },
  groupHeadText: {
    ...Typography.caption,
    fontWeight: "600",
    fontSize: 10,
  },
  memberDetails: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  detailText: {
    ...Typography.caption,
  },
});

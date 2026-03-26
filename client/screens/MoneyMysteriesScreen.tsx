import React, { useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";
import type { MoneyMysteriesStackParamList } from "@/navigation/MoneyMysteriesStackNavigator";

interface BlogPost {
  id: number;
  title: string;
  description: string | null;
  blog_url: string;
  image_url: string | null;
  category: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
}

type NavigationProp = NativeStackNavigationProp<MoneyMysteriesStackParamList>;

const CATEGORY_COLORS: Record<string, string> = {
  "General": "#0A4D68",
  "Investment Basics": "#00C896",
  "Mutual Funds": "#3498DB",
  "Financial Planning": "#E5A525",
  "Tax & Regulations": "#E74C3C",
  "Smart Tips": "#9B59B6",
};

const CATEGORY_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  "General": "book-open",
  "Investment Basics": "book",
  "Mutual Funds": "pie-chart",
  "Financial Planning": "compass",
  "Tax & Regulations": "file-text",
  "Smart Tips": "zap",
};

function BlogCard({ post, theme, onPress }: { post: BlogPost; theme: any; onPress: () => void }) {
  const color = CATEGORY_COLORS[post.category] || "#0A4D68";
  const icon = CATEGORY_ICONS[post.category] || "book-open";

  return (
    <Pressable
      style={({ pressed }) => [
        styles.blogCard,
        { backgroundColor: theme.cardBackground, borderColor: theme.border },
        pressed ? { opacity: 0.85, transform: [{ scale: 0.98 }] } : null,
      ]}
      onPress={onPress}
    >
      <View style={[styles.cardAccent, { backgroundColor: color }]} />
      <View style={styles.cardContent}>
        <View style={styles.cardTopRow}>
          <View style={[styles.cardIconCircle, { backgroundColor: color + '15' }]}>
            <Feather name={icon} size={18} color={color} />
          </View>
          <View style={[styles.categoryBadge, { backgroundColor: color + '12' }]}>
            <ThemedText style={[styles.categoryText, { color }]}>{post.category}</ThemedText>
          </View>
        </View>
        <ThemedText style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>
          {post.title}
        </ThemedText>
        {post.description ? (
          <ThemedText style={[styles.cardDescription, { color: theme.textSecondary }]} numberOfLines={2}>
            {post.description}
          </ThemedText>
        ) : null}
        <View style={styles.cardFooter}>
          <View style={styles.readMoreRow}>
            <ThemedText style={[styles.readMoreText, { color }]}>Read Article</ThemedText>
            <Feather name="arrow-right" size={14} color={color} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

export default function MoneyMysteriesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const navigation = useNavigation<NavigationProp>();

  const { data, isLoading, isError, refetch, isRefetching } = useQuery<{ success: boolean; data: BlogPost[] }>({
    queryKey: ['/api/money-mysteries'],
    staleTime: 5 * 60 * 1000,
  });

  const posts = data?.data || [];

  const categories = [...new Set(posts.map(p => p.category))];
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const [notPublishedMessage, setNotPublishedMessage] = useState<string | null>(null);

  const filteredPosts = selectedCategory
    ? posts.filter(p => p.category === selectedCategory)
    : posts;

  const handlePostPress = (post: BlogPost) => {
    if (!post.blog_url || post.blog_url.trim() === '') {
      setNotPublishedMessage(post.title);
      setTimeout(() => setNotPublishedMessage(null), 3000);
      return;
    }
    navigation.navigate("BlogViewer", { url: post.blog_url, title: post.title });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: headerHeight + Spacing.lg,
          paddingBottom: tabBarHeight + Spacing.xl,
        },
      ]}
      showsVerticalScrollIndicator={false}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={theme.primary} />
      }
    >
      <View style={[styles.heroBanner, { backgroundColor: theme.primary }]}>
        <View style={styles.heroContent}>
          <View style={styles.heroIconRow}>
            <View style={[styles.heroIconCircle, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
              <Feather name="book-open" size={28} color="#FFFFFF" />
            </View>
          </View>
          <ThemedText style={styles.heroTitle}>Money Mysteries</ThemedText>
          <ThemedText style={styles.heroSubtitle}>
            Your learning hub for smart investing. Explore articles to become a confident investor.
          </ThemedText>
        </View>
        <View style={[styles.heroDecor, { backgroundColor: 'rgba(0,200,150,0.15)' }]} />
      </View>

      {notPublishedMessage ? (
        <View style={[styles.notPublishedBanner, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}>
          <Feather name="clock" size={16} color="#D97706" />
          <ThemedText style={styles.notPublishedText}>
            Not yet Published
          </ThemedText>
        </View>
      ) : null}

      {categories.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            style={[
              styles.filterPill,
              !selectedCategory ? { backgroundColor: theme.primary } : { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, borderWidth: 1 },
            ]}
            onPress={() => setSelectedCategory(null)}
          >
            <ThemedText style={[styles.filterText, { color: !selectedCategory ? '#FFFFFF' : theme.text }]}>
              All ({posts.length})
            </ThemedText>
          </Pressable>
          {categories.map(cat => {
            const count = posts.filter(p => p.category === cat).length;
            const isSelected = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                style={[
                  styles.filterPill,
                  isSelected ? { backgroundColor: theme.primary } : { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, borderWidth: 1 },
                ]}
                onPress={() => setSelectedCategory(isSelected ? null : cat)}
              >
                <ThemedText style={[styles.filterText, { color: isSelected ? '#FFFFFF' : theme.text }]}>
                  {cat} ({count})
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
          <ThemedText style={[styles.loadingText, { color: theme.textSecondary }]}>
            Loading articles...
          </ThemedText>
        </View>
      ) : isError ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="alert-circle" size={48} color={theme.danger} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            Unable to load articles
          </ThemedText>
          <Pressable style={[styles.retryButton, { backgroundColor: theme.primary }]} onPress={() => refetch()}>
            <ThemedText style={styles.retryText}>Retry</ThemedText>
          </Pressable>
        </View>
      ) : filteredPosts.length === 0 ? (
        <View style={[styles.emptyState, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="book-open" size={48} color={theme.textTertiary} />
          <ThemedText style={[styles.emptyTitle, { color: theme.text }]}>
            No articles found
          </ThemedText>
          <ThemedText style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
            Check back soon for new content.
          </ThemedText>
        </View>
      ) : (
        <View style={styles.postsList}>
          {filteredPosts.map((post) => (
            <BlogCard key={post.id} post={post} theme={theme} onPress={() => handlePostPress(post)} />
          ))}
        </View>
      )}

      <View style={[styles.footerCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Feather name="info" size={16} color={theme.primary} />
        <ThemedText style={[styles.footerText, { color: theme.textSecondary }]}>
          Content is for educational purposes only and does not constitute investment advice.
        </ThemedText>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  heroBanner: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  heroContent: {
    padding: Spacing.xl,
    paddingVertical: Spacing["2xl"],
    zIndex: 1,
  },
  heroIconRow: {
    marginBottom: Spacing.md,
  },
  heroIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: Spacing.xs,
  },
  heroSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 20,
  },
  heroDecor: {
    position: 'absolute',
    right: -30,
    top: -30,
    width: 140,
    height: 140,
    borderRadius: 70,
  },
  filterRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  filterPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: 20,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '600',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing["5xl"],
    gap: Spacing.md,
  },
  loadingText: {
    fontSize: 14,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing["4xl"],
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.sm,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  postsList: {
    gap: Spacing.md,
  },
  blogCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  cardAccent: {
    width: 4,
  },
  cardContent: {
    flex: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: 12,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  cardDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: Spacing.xs,
  },
  readMoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  readMoreText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: Spacing.sm,
  },
  footerText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  notPublishedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  notPublishedText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D97706',
  },
});

import React, { useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Linking,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useTheme } from "@/hooks/useTheme";
import { ThemedText } from "@/components/ThemedText";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

interface ContentCategory {
  id: string;
  title: string;
  icon: keyof typeof Feather.glyphMap;
  color: string;
  articles: Article[];
}

interface Article {
  id: string;
  title: string;
  summary: string;
  readTime: string;
  icon: keyof typeof Feather.glyphMap;
}

const contentCategories: ContentCategory[] = [
  {
    id: "basics",
    title: "Investment Basics",
    icon: "book-open",
    color: "#0A4D68",
    articles: [
      {
        id: "b1",
        title: "What is a Mutual Fund?",
        summary: "Understand how mutual funds pool money from investors to create a diversified portfolio managed by professionals.",
        readTime: "3 min read",
        icon: "help-circle",
      },
      {
        id: "b2",
        title: "SIP vs Lumpsum Investment",
        summary: "Learn the difference between systematic investing and one-time investments, and when to use each approach.",
        readTime: "4 min read",
        icon: "repeat",
      },
      {
        id: "b3",
        title: "Power of Compounding",
        summary: "Discover how your money grows exponentially over time when returns generate their own returns.",
        readTime: "3 min read",
        icon: "trending-up",
      },
      {
        id: "b4",
        title: "Understanding NAV",
        summary: "Net Asset Value explained - how fund prices are calculated and what it means for your investment.",
        readTime: "2 min read",
        icon: "dollar-sign",
      },
    ],
  },
  {
    id: "types",
    title: "Types of Mutual Funds",
    icon: "layers",
    color: "#00C896",
    articles: [
      {
        id: "t1",
        title: "Equity Funds",
        summary: "High-growth potential funds that invest in stocks. Understand large-cap, mid-cap, and small-cap categories.",
        readTime: "4 min read",
        icon: "bar-chart-2",
      },
      {
        id: "t2",
        title: "Debt Funds",
        summary: "Lower-risk funds investing in bonds and fixed income securities. Ideal for conservative investors.",
        readTime: "3 min read",
        icon: "shield",
      },
      {
        id: "t3",
        title: "Hybrid Funds",
        summary: "Best of both worlds - combining equity and debt to balance risk and returns in a single fund.",
        readTime: "3 min read",
        icon: "git-merge",
      },
      {
        id: "t4",
        title: "ELSS - Tax Saving Funds",
        summary: "Save up to Rs. 46,800 in taxes under Section 80C while building wealth through equity investments.",
        readTime: "4 min read",
        icon: "percent",
      },
    ],
  },
  {
    id: "planning",
    title: "Financial Planning",
    icon: "compass",
    color: "#E5A525",
    articles: [
      {
        id: "p1",
        title: "Emergency Fund Planning",
        summary: "Why you need 6-12 months of expenses set aside and the best instruments to park your emergency fund.",
        readTime: "3 min read",
        icon: "life-buoy",
      },
      {
        id: "p2",
        title: "Retirement Planning",
        summary: "Start early, retire wealthy. Calculate how much you need and the right investment mix for retirement.",
        readTime: "5 min read",
        icon: "sunset",
      },
      {
        id: "p3",
        title: "Child Education Planning",
        summary: "Plan and invest systematically to build a corpus for your child's higher education needs.",
        readTime: "4 min read",
        icon: "award",
      },
      {
        id: "p4",
        title: "Goal-Based Investing",
        summary: "Align your investments with specific life goals - from buying a home to planning a vacation.",
        readTime: "3 min read",
        icon: "target",
      },
    ],
  },
  {
    id: "tax",
    title: "Tax & Regulations",
    icon: "file-text",
    color: "#E74C3C",
    articles: [
      {
        id: "tx1",
        title: "Capital Gains Tax on Mutual Funds",
        summary: "STCG vs LTCG - understand how your mutual fund profits are taxed based on holding period.",
        readTime: "5 min read",
        icon: "clipboard",
      },
      {
        id: "tx2",
        title: "Tax Harvesting Strategy",
        summary: "A smart strategy to book long-term capital gains annually to optimize your tax liability.",
        readTime: "4 min read",
        icon: "scissors",
      },
      {
        id: "tx3",
        title: "IDCW vs Growth Option",
        summary: "Which is better for you? Compare dividend (IDCW) and growth options in mutual funds.",
        readTime: "3 min read",
        icon: "git-branch",
      },
    ],
  },
  {
    id: "smart",
    title: "Smart Investing Tips",
    icon: "zap",
    color: "#9B59B6",
    articles: [
      {
        id: "s1",
        title: "Avoid These Common Mistakes",
        summary: "Top investing mistakes that can cost you returns - timing the market, chasing past performance, and more.",
        readTime: "4 min read",
        icon: "alert-triangle",
      },
      {
        id: "s2",
        title: "Importance of Asset Allocation",
        summary: "Don't put all eggs in one basket. Learn how to spread investments across asset classes.",
        readTime: "4 min read",
        icon: "pie-chart",
      },
      {
        id: "s3",
        title: "When to Exit a Fund?",
        summary: "Know when to stay invested and when it's time to switch or redeem your mutual fund investments.",
        readTime: "3 min read",
        icon: "log-out",
      },
      {
        id: "s4",
        title: "Understanding Risk Profiles",
        summary: "Conservative, moderate, or aggressive - find out which investor type you are and invest accordingly.",
        readTime: "3 min read",
        icon: "sliders",
      },
    ],
  },
];

function ArticleCard({ article, theme }: { article: Article; theme: any }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Pressable
      style={({ pressed }) => [
        styles.articleCard,
        { backgroundColor: theme.cardBackground, borderColor: theme.border },
        pressed ? { opacity: 0.8 } : null,
      ]}
      onPress={() => setExpanded(!expanded)}
    >
      <View style={styles.articleHeader}>
        <View style={[styles.articleIcon, { backgroundColor: theme.primary + '12' }]}>
          <Feather name={article.icon} size={16} color={theme.primary} />
        </View>
        <View style={styles.articleTitleContainer}>
          <ThemedText style={[styles.articleTitle, { color: theme.text }]}>
            {article.title}
          </ThemedText>
          <ThemedText style={[styles.readTime, { color: theme.textTertiary }]}>
            {article.readTime}
          </ThemedText>
        </View>
        <Feather
          name={expanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={theme.textSecondary}
        />
      </View>
      {expanded ? (
        <View style={styles.articleBody}>
          <ThemedText style={[styles.articleSummary, { color: theme.textSecondary }]}>
            {article.summary}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

function CategorySection({ category, theme }: { category: ContentCategory; theme: any }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <View style={styles.categorySection}>
      <Pressable
        style={styles.categoryHeader}
        onPress={() => setCollapsed(!collapsed)}
      >
        <View style={[styles.categoryIconContainer, { backgroundColor: category.color + '15' }]}>
          <Feather name={category.icon} size={20} color={category.color} />
        </View>
        <View style={styles.categoryTitleContainer}>
          <ThemedText style={[styles.categoryTitle, { color: theme.text }]}>
            {category.title}
          </ThemedText>
          <ThemedText style={[styles.categoryCount, { color: theme.textSecondary }]}>
            {category.articles.length} articles
          </ThemedText>
        </View>
        <Feather
          name={collapsed ? "chevron-right" : "chevron-down"}
          size={20}
          color={theme.textSecondary}
        />
      </Pressable>
      {!collapsed ? (
        <View style={styles.articlesList}>
          {category.articles.map((article) => (
            <ArticleCard key={article.id} article={article} theme={theme} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function MoneyMysteriesScreen() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();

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
            Your learning hub for smart investing. Explore topics to become a confident investor.
          </ThemedText>
        </View>
        <View style={[styles.heroDecor, { backgroundColor: 'rgba(0,200,150,0.15)' }]} />
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="book" size={20} color={theme.primary} />
          <ThemedText style={[styles.statNumber, { color: theme.text }]}>
            {contentCategories.reduce((sum, cat) => sum + cat.articles.length, 0)}
          </ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Articles
          </ThemedText>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="folder" size={20} color="#00C896" />
          <ThemedText style={[styles.statNumber, { color: theme.text }]}>
            {contentCategories.length}
          </ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Categories
          </ThemedText>
        </View>
        <View style={[styles.statCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <Feather name="clock" size={20} color="#E5A525" />
          <ThemedText style={[styles.statNumber, { color: theme.text }]}>
            ~45 min
          </ThemedText>
          <ThemedText style={[styles.statLabel, { color: theme.textSecondary }]}>
            Total Read
          </ThemedText>
        </View>
      </View>

      {contentCategories.map((category) => (
        <CategorySection key={category.id} category={category} theme={theme} />
      ))}

      <View style={[styles.footerCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
        <Feather name="info" size={18} color={theme.primary} />
        <ThemedText style={[styles.footerText, { color: theme.textSecondary }]}>
          Content is for educational purposes only and does not constitute investment advice. Always consult your financial advisor before making investment decisions.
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
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: 4,
  },
  statNumber: {
    fontSize: 16,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 11,
  },
  categorySection: {
    gap: Spacing.sm,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  categoryIconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  categoryTitleContainer: {
    flex: 1,
  },
  categoryTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  categoryCount: {
    fontSize: 12,
    marginTop: 1,
  },
  articlesList: {
    gap: Spacing.sm,
    paddingLeft: Spacing.xs,
  },
  articleCard: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
  },
  articleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  articleIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  articleTitleContainer: {
    flex: 1,
  },
  articleTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  readTime: {
    fontSize: 11,
    marginTop: 1,
  },
  articleBody: {
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
  articleSummary: {
    fontSize: 13,
    lineHeight: 19,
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
});

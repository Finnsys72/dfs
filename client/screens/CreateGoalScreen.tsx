import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useHeaderHeight } from "@react-navigation/elements";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRoute } from "@react-navigation/native";

import { useTheme } from "@/hooks/useTheme";
import { useAuth } from "@/contexts/AuthContext";
import { useFamily } from "@/contexts/FamilyContext";
import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

const GOAL_TYPES = [
  { id: 1, label: "Child's Education", icon: "book" as const, color: "#3B82F6", bgLight: "#EFF6FF" },
  { id: 2, label: "Child's Marriage", icon: "heart" as const, color: "#EC4899", bgLight: "#FDF2F8" },
  { id: 3, label: "Retirement", icon: "sunset" as const, color: "#F59E0B", bgLight: "#FFFBEB" },
  { id: 4, label: "Wealth Building", icon: "trending-up" as const, color: "#10B981", bgLight: "#ECFDF5" },
];

const GOAL_ITEMS = [
  { id: 1, label: "Car" },
  { id: 2, label: "Home" },
  { id: 3, label: "Vacation" },
  { id: 4, label: "Celebration" },
  { id: 5, label: "Other" },
];

type GoalResult = {
  gid?: string;
  goal_name?: string;
  start_date?: string;
  target_date?: string;
  child_name?: string;
  child_age?: string;
  goal_type?: string;
  goal_cost?: string;
  goal_years?: string;
  inflation_rate?: string;
  roi?: string;
  future_value_cost?: string;
  savings?: string;
  future_value_savings?: string;
  net_future_value?: string;
  lumpsum_invest?: string;
  annual_invest?: string;
  monthly_invest?: string;
};

function formatCurrency(val: string | number | undefined): string {
  if (!val) return "\u20B90";
  const num = typeof val === "string" ? parseFloat(val) : val;
  if (isNaN(num)) return "\u20B90";
  if (num >= 100) {
    return `\u20B9${(num / 100).toFixed(2)} Cr`;
  } else {
    return `\u20B9${num.toFixed(2)} L`;
  }
}

function formatMonthly(val: string | number | undefined): string {
  if (!val) return "\u20B90";
  const num = typeof val === "string" ? parseFloat(val) : val;
  if (isNaN(num)) return "\u20B90";
  const inThousands = num * 1000;
  if (inThousands >= 100000) {
    return `\u20B9${(inThousands / 100000).toFixed(2)} L`;
  } else if (inThousands >= 1000) {
    return `\u20B9${(inThousands / 1000).toFixed(1)} K`;
  }
  return `\u20B9${inThousands.toFixed(0)}`;
}

export default function CreateGoalScreen({ navigation }: any) {
  const { theme } = useTheme();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  const queryClient = useQueryClient();
  const route = useRoute();
  const editGid = (route.params as any)?.gid as string | undefined;
  const isEditMode = !!editGid;

  const [goalType, setGoalType] = useState<number | null>(null);
  const [goalItem, setGoalItem] = useState<number | null>(5);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [years, setYears] = useState("");
  const [cost, setCost] = useState("");
  const [inflation, setInflation] = useState("7");
  const [expectedReturn, setExpectedReturn] = useState("12");
  const [currentSaving, setCurrentSaving] = useState("0");
  const [retirementAge, setRetirementAge] = useState("");
  const [lifeExpectancy, setLifeExpectancy] = useState("");
  const [monthlySpending, setMonthlySpending] = useState("");
  const [postRetirementROI, setPostRetirementROI] = useState("8");
  const [errors, setErrors] = useState<string[]>([]);
  const [result, setResult] = useState<GoalResult | null>(null);
  const [loadingGoal, setLoadingGoal] = useState(false);

  useEffect(() => {
    if (isEditMode && editGid && user?.usr && user?.pwd) {
      setLoadingGoal(true);
      const fetchGoal = async () => {
        try {
          const url = new URL(`/api/goals/${editGid}`, getApiUrl());
          url.searchParams.set("usr", user.usr);
          url.searchParams.set("pwd", user.pwd);
          if (selectedMemberId && String(selectedMemberId) !== "0") {
            url.searchParams.set("invid", String(selectedMemberId));
          }
          const res = await fetch(url.toString());
          const data = await res.json();
          if (data.success && data.goal) {
            const g = data.goal;
            const gtp = parseInt(String(g.goal_type || 0));
            setGoalType(gtp);
            setInflation(String(g.inflation_rate || "7"));
            setExpectedReturn(String(g.roi || "12"));
            setCurrentSaving(String(g.savings || "0"));

            if (gtp === 1 || gtp === 2) {
              setName(g.child_name || g.goal_name || "");
              setAge(String(g.child_age || ""));
              setYears(String(g.goal_years || ""));
              setCost(String(g.goal_cost || ""));
            } else if (gtp === 3) {
              setAge(String(g.curr_age || ""));
              setRetirementAge(String(g.ret_age || ""));
              setLifeExpectancy(String(g.life_exp || ""));
              setMonthlySpending(String(g.monthly_spending || ""));
              setPostRetirementROI(String(g.roi_post_retirement || "8"));
            } else if (gtp === 4) {
              setName(g.goal_name || "");
              setGoalItem(parseInt(String(g.goal_item || 5)));
              setYears(String(g.goal_years || ""));
              setCost(String(g.goal_cost || ""));
            }
          }
        } catch (e) {
          setErrors(["Failed to load goal details"]);
        } finally {
          setLoadingGoal(false);
        }
      };
      fetchGoal();
    }
  }, [editGid, isEditMode]);

  const selectedGoalType = GOAL_TYPES.find((g) => g.id === goalType);

  const nameLabel = useMemo(() => {
    switch (goalType) {
      case 1: return "Child's Name";
      case 2: return "Child's Name";
      case 3: return "Your Name";
      case 4: return "Goal Name";
      default: return "Name";
    }
  }, [goalType]);

  const ageLabel = useMemo(() => {
    switch (goalType) {
      case 1: return "Child's Current Age";
      case 2: return "Child's Current Age";
      case 3: return "Your Current Age";
      case 4: return "Current Age";
      default: return "Age";
    }
  }, [goalType]);

  const createGoalMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, any> = {
        usr: user?.usr,
        pwd: user?.pwd,
        gtp: goalType,
        c_inf: parseFloat(inflation) || 7,
        c_ret: parseFloat(expectedReturn) || 12,
        c_saving: parseFloat(currentSaving) || 0,
      };

      if (isEditMode && editGid) {
        body.gid = editGid;
      }

      if (selectedMemberId !== null && selectedMemberId !== undefined && selectedMemberId !== 0 && selectedMemberId !== "0") {
        body.invid = String(selectedMemberId);
      }

      if (goalType === 1 || goalType === 2) {
        body.c_name = name;
        body.c_age = parseInt(age) || 0;
        body.c_year = parseInt(years) || 0;
        body.c_cost = parseFloat(cost) || 0;
      } else if (goalType === 3) {
        body.h_curr_age = parseInt(age) || 0;
        body.c_ret_age = parseInt(retirementAge) || 60;
        body.c_life_exp = parseInt(lifeExpectancy) || 80;
        body.c_monthly_spending = parseFloat(monthlySpending) || 0;
        body.c_ret_post = parseFloat(postRetirementROI) || 8;
      } else if (goalType === 4) {
        body.goal_name = name;
        body.goal_item = goalItem;
        body.c_year = parseInt(years) || 0;
        body.c_cost = parseFloat(cost) || 0;
      }

      const response = await apiRequest("POST", "/api/goals/create", body);
      const createData = await response.json();

      if (createData.success && createData.results && createData.results.length > 0) {
        const createdGoal = createData.results[0];
        const gid = createdGoal.gid;

        if (gid) {
          const baseUrl = getApiUrl();
          let fetchUrl = `${baseUrl}/api/goals/${gid}?usr=${encodeURIComponent(user?.usr || "")}&pwd=${encodeURIComponent(user?.pwd || "")}`;
          if (selectedMemberId !== null && selectedMemberId !== undefined && String(selectedMemberId) !== "0" && String(selectedMemberId) !== "") {
            fetchUrl += `&invid=${encodeURIComponent(String(selectedMemberId))}`;
          }
          const detailRes = await fetch(fetchUrl);
          const detailData = await detailRes.json();
          if (detailData.success && detailData.goal) {
            return { success: true, goal: detailData.goal };
          }
        }
        return { success: true, goal: createdGoal };
      }

      return createData;
    },
    onSuccess: (data) => {
      if (data.success && data.goal) {
        setResult(data.goal);
        setErrors([]);
        queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
      } else if (data.code === 0 && data.errors) {
        setErrors(data.errors);
        setResult(null);
      } else if (data.code === -1) {
        setErrors(["Authentication failed. Please re-login and try again."]);
        setResult(null);
      } else {
        setErrors(["Something went wrong. Please try again."]);
        setResult(null);
      }
    },
    onError: () => {
      setErrors(["Failed to create goal. Please check your connection and try again."]);
      setResult(null);
    },
  });

  const isChildGoal = goalType === 1 || goalType === 2;
  const isWealthGoal = goalType === 4;
  const isRetirementGoal = goalType === 3;

  const handleSubmit = () => {
    const validationErrors: string[] = [];
    if (!goalType) validationErrors.push("Please select a goal type");

    if (isChildGoal) {
      if (!name.trim()) validationErrors.push("Child's Name is required");
      if (!age.trim() || parseInt(age) <= 0) validationErrors.push("Child's Current Age is required");
      if (!years.trim() || parseInt(years) <= 0) validationErrors.push("Years Left to Goal is required");
      if (!cost.trim() || parseFloat(cost) <= 0) validationErrors.push("Estimated Cost (in Lakhs) is required");
    } else if (isRetirementGoal) {
      if (!age.trim() || parseInt(age) <= 0) validationErrors.push("Current Age is required");
      if (!retirementAge.trim() || parseInt(retirementAge) <= 0) validationErrors.push("Retirement Age is required");
      if (!lifeExpectancy.trim() || parseInt(lifeExpectancy) <= 0) validationErrors.push("Life Expectancy is required");
      if (!monthlySpending.trim() || parseFloat(monthlySpending) <= 0) validationErrors.push("Current Monthly Spending is required");
    } else if (isWealthGoal) {
      if (!name.trim()) validationErrors.push("Goal Name is required");
      if (!goalItem) validationErrors.push("Goal Item is required");
      if (!years.trim() || parseInt(years) <= 0) validationErrors.push("Years Left to Goal is required");
      if (!cost.trim() || parseFloat(cost) <= 0) validationErrors.push("Current Cost of Goal (in Lakhs) is required");
    }

    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors([]);
    createGoalMutation.mutate();
  };

  const handleCreateAnother = () => {
    if (isEditMode) {
      navigation.goBack();
      return;
    }
    setResult(null);
    setGoalType(null);
    setGoalItem(null);
    setName("");
    setAge("");
    setYears("");
    setCost("");
    setInflation("7");
    setExpectedReturn("12");
    setCurrentSaving("0");
    setRetirementAge("");
    setLifeExpectancy("");
    setMonthlySpending("");
    setPostRetirementROI("8");
    setErrors([]);
  };

  if (result) {
    return (
      <ThemedView style={styles.container}>
        <KeyboardAwareScrollViewCompat
          contentContainerStyle={[
            styles.content,
            { paddingTop: Spacing.xl, paddingBottom: insets.bottom + Spacing["3xl"] },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.successHeader, { backgroundColor: "#F0FDF4" }]}>
            <View style={[styles.successIcon, { backgroundColor: "#00C896" }]}>
              <Feather name="check" size={28} color="#FFFFFF" />
            </View>
            <ThemedText style={[styles.successTitle, { color: "#065F46" }]}>
              {isEditMode ? "Goal Updated Successfully!" : "Goal Created Successfully!"}
            </ThemedText>
            <ThemedText style={[styles.successGoalName, { color: "#0A4D68" }]}>
              {result.goal_name || name}
            </ThemedText>
          </View>

          <View style={[styles.resultCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ThemedText style={[styles.resultSectionTitle, { color: "#0A4D68" }]}>
              Goal Summary
            </ThemedText>

            {result.goal_type ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Goal Type</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>
                  {result.goal_type === "1" ? "Child's Education" : result.goal_type === "2" ? "Child's Marriage" : result.goal_type === "3" ? "Retirement" : result.goal_type === "4" ? "Wealth Building" : result.goal_type}
                </ThemedText>
              </View>
            ) : null}
            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Start Date</ThemedText>
              <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.start_date || "-"}</ThemedText>
            </View>
            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Target Date</ThemedText>
              <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.target_date || "-"}</ThemedText>
            </View>
            {result.goal_years ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Goal Duration</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.goal_years} Years</ThemedText>
              </View>
            ) : null}
            {result.goal_cost ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Current Cost</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{formatCurrency(result.goal_cost)}</ThemedText>
              </View>
            ) : null}
            {result.monthly_spending ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Monthly Spending</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{formatCurrency(result.monthly_spending)}</ThemedText>
              </View>
            ) : null}
            {result.ret_age ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Retirement Age</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.ret_age} Years</ThemedText>
              </View>
            ) : null}
            {result.life_exp ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Life Expectancy</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.life_exp} Years</ThemedText>
              </View>
            ) : null}
            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Inflation Rate</ThemedText>
              <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.inflation_rate || inflation}%</ThemedText>
            </View>
            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Expected Return (ROI)</ThemedText>
              <ThemedText style={[styles.resultValue, { color: theme.text }]}>{result.roi || expectedReturn}%</ThemedText>
            </View>
            {result.roi_post_retirement ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Post-Retirement ROI</ThemedText>
                <ThemedText style={[styles.resultValue, { color: theme.text }]}>{String(result.roi_post_retirement).trim()}%</ThemedText>
              </View>
            ) : null}
          </View>

          <View style={[styles.resultCard, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
            <ThemedText style={[styles.resultSectionTitle, { color: "#E5A525" }]}>
              Investment Required
            </ThemedText>

            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Future Value of Goal</ThemedText>
              <ThemedText style={[styles.resultValue, { color: "#EF4444" }]}>{formatCurrency(result.future_value_cost)}</ThemedText>
            </View>
            {result.future_value_savings && parseFloat(result.future_value_savings) > 0 ? (
              <View style={styles.resultRow}>
                <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Future Value of Savings</ThemedText>
                <ThemedText style={[styles.resultValue, { color: "#00C896" }]}>{formatCurrency(result.future_value_savings)}</ThemedText>
              </View>
            ) : null}
            <View style={styles.resultRow}>
              <ThemedText style={[styles.resultLabel, { color: theme.textSecondary }]}>Net Amount Needed</ThemedText>
              <ThemedText style={[styles.resultValue, { color: theme.text, fontWeight: "700" }]}>{formatCurrency(result.net_future_value)}</ThemedText>
            </View>

            <View style={[styles.investmentHighlights, { borderTopColor: theme.border }]}>
              <View style={styles.investHighlightItem}>
                <ThemedText style={[styles.investLabel, { color: theme.textSecondary }]}>Save & Invest Monthly</ThemedText>
                <ThemedText style={[styles.investValue, { color: "#E5A525" }]}>{formatCurrency(result.monthly_invest)}</ThemedText>
              </View>
              <View style={[styles.investDivider, { backgroundColor: theme.border }]} />
              <View style={styles.investHighlightItem}>
                <ThemedText style={[styles.investLabel, { color: theme.textSecondary }]}>Save or Invest Annually</ThemedText>
                <ThemedText style={[styles.investValue, { color: "#00C896" }]}>{formatCurrency(result.annual_invest)}</ThemedText>
              </View>
              <View style={[styles.investDivider, { backgroundColor: theme.border }]} />
              <View style={styles.investHighlightItem}>
                <ThemedText style={[styles.investLabel, { color: theme.textSecondary }]}>Invest at a Go (Lumpsum)</ThemedText>
                <ThemedText style={[styles.investValue, { color: "#0A4D68" }]}>{formatCurrency(result.lumpsum_invest)}</ThemedText>
              </View>
            </View>
          </View>

          <View style={styles.resultButtons}>
            <Pressable
              style={[styles.primaryButton, { backgroundColor: "#0A4D68" }]}
              onPress={handleCreateAnother}
              testID="button-create-another-goal"
            >
              <Feather name={isEditMode ? "arrow-left" : "plus"} size={18} color="#FFFFFF" />
              <ThemedText style={styles.primaryButtonText}>{isEditMode ? "Back to Targets" : "Create Another Goal"}</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.secondaryButton, { borderColor: "#0A4D68" }]}
              onPress={() => navigation.goBack()}
              testID="button-back-to-targets"
            >
              <Feather name="arrow-left" size={18} color="#0A4D68" />
              <ThemedText style={[styles.secondaryButtonText, { color: "#0A4D68" }]}>
                Back to Targets
              </ThemedText>
            </Pressable>
          </View>
        </KeyboardAwareScrollViewCompat>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <KeyboardAwareScrollViewCompat
        contentContainerStyle={[
          styles.content,
          { paddingTop: Spacing.xl, paddingBottom: 80 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {loadingGoal ? (
          <View style={{ alignItems: "center", paddingVertical: 40 }}>
            <ActivityIndicator size="large" color="#0A4D68" />
            <ThemedText style={{ color: theme.textSecondary, marginTop: 12, fontSize: 14 }}>Loading goal details...</ThemedText>
          </View>
        ) : null}

        <ThemedText style={[styles.formTitle, { color: "#0A4D68" }]}>
          {isEditMode ? "Edit Financial Goal" : "Create a New Financial Goal"}
        </ThemedText>

        {errors.length > 0 ? (
          <View style={[styles.errorBox, { backgroundColor: "#FEF2F2", borderColor: "#FCA5A5" }]}>
            {errors.map((err, i) => (
              <View key={i} style={styles.errorRow}>
                <Feather name="alert-circle" size={14} color="#EF4444" />
                <ThemedText style={[styles.errorText, { color: "#DC2626" }]}>
                  {err}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : null}

        <ThemedText style={[styles.sectionLabel, { color: theme.text }]}>
          Select Goal Type
        </ThemedText>
        <View style={styles.goalTypeGrid}>
          {GOAL_TYPES.map((gt) => {
            const isSelected = goalType === gt.id;
            return (
              <Pressable
                key={gt.id}
                style={[
                  styles.goalTypeCard,
                  {
                    backgroundColor: isSelected ? gt.color : theme.cardBackground,
                    borderColor: isSelected ? gt.color : theme.border,
                  },
                ]}
                onPress={() => {
                  setGoalType(gt.id);
                  setGoalItem(gt.id === 4 ? 5 : null);
                  setErrors([]);
                }}
                testID={`button-goal-type-${gt.id}`}
              >
                <View style={[styles.goalTypeIconWrap, { backgroundColor: isSelected ? "rgba(255,255,255,0.25)" : gt.bgLight }]}>
                  <Feather
                    name={gt.icon}
                    size={26}
                    color={isSelected ? "#FFFFFF" : gt.color}
                  />
                </View>
                <ThemedText
                  style={[
                    styles.goalTypeLabel,
                    { color: isSelected ? "#FFFFFF" : theme.text },
                  ]}
                >
                  {gt.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        {goalType === 4 ? (
          <>
            <ThemedText style={[styles.sectionLabel, { color: theme.text }]}>
              Select Goal Item<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
            </ThemedText>
            <View style={styles.goalItemRow}>
              {GOAL_ITEMS.map((gi) => (
                <Pressable
                  key={gi.id}
                  style={[
                    styles.goalItemChip,
                    {
                      backgroundColor: goalItem === gi.id ? "#E5A525" : theme.cardBackground,
                      borderColor: goalItem === gi.id ? "#E5A525" : theme.border,
                    },
                  ]}
                  onPress={() => {
                    setGoalItem(gi.id);
                    setErrors([]);
                  }}
                  testID={`button-goal-item-${gi.id}`}
                >
                  <ThemedText
                    style={[
                      styles.goalItemLabel,
                      { color: goalItem === gi.id ? "#FFFFFF" : theme.text },
                    ]}
                  >
                    {gi.label}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {goalType ? (
          <>
            <ThemedText style={[styles.sectionLabel, { color: theme.text }]}>
              Goal Details
            </ThemedText>

            {isRetirementGoal ? (
              <>
                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    Current Age<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={age}
                    onChangeText={setAge}
                    placeholder="e.g. 35"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-age"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Retirement Age<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={retirementAge}
                      onChangeText={setRetirementAge}
                      placeholder="e.g. 60"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-retirement-age"
                    />
                  </View>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Life Expectancy<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={lifeExpectancy}
                      onChangeText={setLifeExpectancy}
                      placeholder="e.g. 80"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-life-expectancy"
                    />
                  </View>
                </View>

                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    Current Monthly Spending<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={monthlySpending}
                    onChangeText={setMonthlySpending}
                    placeholder="e.g. 50000"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-monthly-spending"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Inflation Rate (%)
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={inflation}
                      onChangeText={setInflation}
                      placeholder="7"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-inflation"
                    />
                  </View>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Expected Return (%)
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={expectedReturn}
                      onChangeText={setExpectedReturn}
                      placeholder="12"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-return"
                    />
                  </View>
                </View>

                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    ROI Post Retirement (%)<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={postRetirementROI}
                    onChangeText={setPostRetirementROI}
                    placeholder="8"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-post-ret-roi"
                  />
                </View>

                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    Current Savings (in Lakhs)
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={currentSaving}
                    onChangeText={setCurrentSaving}
                    placeholder="0"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-saving"
                  />
                </View>
              </>
            ) : (
              <>
                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    {nameLabel}{(isChildGoal || isWealthGoal) ? <ThemedText style={{ color: "#EF4444" }}> *</ThemedText> : null}
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={name}
                    onChangeText={setName}
                    placeholder={`Enter ${nameLabel.toLowerCase()}`}
                    placeholderTextColor={theme.textTertiary}
                    testID="input-goal-name"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      {ageLabel}{isChildGoal ? <ThemedText style={{ color: "#EF4444" }}> *</ThemedText> : null}
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={age}
                      onChangeText={setAge}
                      placeholder="e.g. 10"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-age"
                    />
                  </View>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Years to Goal{(isChildGoal || isWealthGoal) ? <ThemedText style={{ color: "#EF4444" }}> *</ThemedText> : null}
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={years}
                      onChangeText={setYears}
                      placeholder="e.g. 10"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-years"
                    />
                  </View>
                </View>

                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    Current Cost of Goal (in Lakhs)<ThemedText style={{ color: "#EF4444" }}> *</ThemedText>
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={cost}
                    onChangeText={setCost}
                    placeholder="e.g. 25"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-cost"
                  />
                </View>

                <View style={styles.inputRow}>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Inflation Rate (%)
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={inflation}
                      onChangeText={setInflation}
                      placeholder="7"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-inflation"
                    />
                  </View>
                  <View style={[styles.inputGroup, styles.inputHalf, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                    <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                      Expected Return (%)
                    </ThemedText>
                    <TextInput
                      style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                      value={expectedReturn}
                      onChangeText={setExpectedReturn}
                      placeholder="12"
                      placeholderTextColor={theme.textTertiary}
                      keyboardType="numeric"
                      testID="input-goal-return"
                    />
                  </View>
                </View>

                <View style={[styles.inputGroup, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <ThemedText style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    Current Savings (in Lakhs)
                  </ThemedText>
                  <TextInput
                    style={[styles.input, { color: theme.text, backgroundColor: theme.inputBackground }]}
                    value={currentSaving}
                    onChangeText={setCurrentSaving}
                    placeholder="0"
                    placeholderTextColor={theme.textTertiary}
                    keyboardType="numeric"
                    testID="input-goal-saving"
                  />
                </View>
              </>
            )}

          </>
        ) : null}
      </KeyboardAwareScrollViewCompat>

      {goalType ? (
        <View style={[styles.submitButtonContainer, { bottom: 0, backgroundColor: theme.backgroundRoot, borderTopColor: theme.border }]}>
          <Pressable
            style={[
              styles.submitButton,
              { backgroundColor: createGoalMutation.isPending ? "#7AACBD" : "#0A4D68" },
            ]}
            onPress={handleSubmit}
            disabled={createGoalMutation.isPending}
            testID="button-submit-goal"
          >
            {createGoalMutation.isPending ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Feather name="check-circle" size={18} color="#FFFFFF" />
            )}
            <ThemedText style={styles.submitButtonText}>
              {createGoalMutation.isPending ? (isEditMode ? "Updating Goal..." : "Creating Goal...") : (isEditMode ? "Update Goal" : "Create Goal")}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.lg,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    ...Typography.h4,
    marginBottom: Spacing.md,
    marginTop: Spacing.md,
  },
  goalTypeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  goalTypeCard: {
    width: "48%",
    flexGrow: 1,
    flexBasis: "45%",
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    alignItems: "center",
    gap: Spacing.md,
  },
  goalTypeIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  goalTypeLabel: {
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  goalItemRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  goalItemChip: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  goalItemLabel: {
    ...Typography.small,
    fontWeight: "500",
  },
  inputGroup: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  inputRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  inputHalf: {
    flex: 1,
  },
  inputLabel: {
    ...Typography.small,
    marginBottom: Spacing.xs,
  },
  input: {
    height: 42,
    borderRadius: BorderRadius.xs,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
  },
  submitButtonContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
    borderTopWidth: 1,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  errorBox: {
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: Spacing.xs,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  errorText: {
    ...Typography.small,
    flex: 1,
  },
  successHeader: {
    alignItems: "center",
    padding: Spacing["2xl"],
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.lg,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  successTitle: {
    ...Typography.h3,
    marginBottom: Spacing.xs,
  },
  successGoalName: {
    ...Typography.h2,
  },
  resultCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  resultSectionTitle: {
    ...Typography.h4,
    marginBottom: Spacing.md,
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.xs,
  },
  resultLabel: {
    ...Typography.small,
    flex: 1,
  },
  resultValue: {
    ...Typography.caption,
    fontWeight: "600",
  },
  investmentHighlights: {
    flexDirection: "row",
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
  },
  investHighlightItem: {
    flex: 1,
    alignItems: "center",
  },
  investDivider: {
    width: 1,
    height: "100%",
  },
  investLabel: {
    ...Typography.small,
    marginBottom: Spacing.xs,
  },
  investValue: {
    fontSize: 14,
    fontWeight: "700",
  },
  resultButtons: {
    gap: Spacing.md,
    marginTop: Spacing.md,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});

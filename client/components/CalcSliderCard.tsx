import React from "react";
import { View, StyleSheet } from "react-native";
import Slider from "@react-native-community/slider";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";

interface Props {
  label: string;
  display: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  minLabel?: string;
  maxLabel?: string;
}

export default function CalcSliderCard({
  label,
  display,
  value,
  min,
  max,
  step,
  onChange,
  minLabel,
  maxLabel,
}: Props) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.cardBackground, borderColor: theme.border },
      ]}
    >
      <ThemedText style={[styles.label, { color: theme.primary }]}>
        {label}
      </ThemedText>
      <View style={styles.valueBox}>
        <View
          style={[
            styles.valuePill,
            { backgroundColor: `${theme.primary}10`, borderColor: theme.primary },
          ]}
        >
          <ThemedText style={[styles.valueText, { color: theme.primary }]}>
            {display}
          </ThemedText>
        </View>
      </View>
      <Slider
        style={styles.slider}
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        minimumTrackTintColor={theme.primary}
        maximumTrackTintColor={theme.border}
        thumbTintColor={theme.accent}
        onValueChange={onChange}
      />
      <View style={styles.rangeRow}>
        <ThemedText style={[styles.rangeText, { color: theme.textSecondary }]}>
          {minLabel ?? String(min)}
        </ThemedText>
        <ThemedText style={[styles.rangeText, { color: theme.textSecondary }]}>
          {maxLabel ?? String(max)}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 10,
  },
  valueBox: { alignItems: "center", marginBottom: 6 },
  valuePill: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 18,
    minWidth: 140,
    alignItems: "center",
  },
  valueText: { fontSize: 18, fontWeight: "700" },
  slider: { width: "100%", height: 36 },
  rangeRow: { flexDirection: "row", justifyContent: "space-between" },
  rangeText: { fontSize: 11 },
});

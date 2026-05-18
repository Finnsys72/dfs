import React from "react";
import { View, StyleSheet } from "react-native";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";

export interface ResultRow {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
  color?: string;
}

export default function CalcResultCard({ rows }: { rows: ResultRow[] }) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.cardBackground, borderColor: theme.border },
      ]}
    >
      {rows.map((row, idx) => (
        <View
          key={idx}
          style={[
            styles.row,
            idx < rows.length - 1 && {
              borderBottomWidth: 1,
              borderBottomColor: theme.border,
            },
          ]}
        >
          <ThemedText
            style={[styles.rowLabel, { color: theme.textSecondary }]}
            numberOfLines={2}
          >
            {row.label}
            {row.sub ? (
              <ThemedText style={[styles.rowSub, { color: theme.textTertiary }]}>
                {`\n${row.sub}`}
              </ThemedText>
            ) : null}
          </ThemedText>
          <ThemedText
            style={[
              styles.rowValue,
              {
                color: row.highlight
                  ? theme.primary
                  : row.color ?? theme.text,
                fontSize: row.highlight ? 18 : 15,
                fontWeight: row.highlight ? "800" : "700",
              },
            ]}
          >
            {row.value}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingVertical: 12,
    gap: 12,
  },
  rowLabel: { flex: 1, fontSize: 13, lineHeight: 18 },
  rowSub: { fontSize: 11, fontWeight: "400" },
  rowValue: { textAlign: "right" },
});

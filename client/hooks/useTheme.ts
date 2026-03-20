import { Colors } from "@/constants/theme";
import { useThemeContext } from "@/contexts/ThemeContext";

export function useTheme() {
  const { resolvedScheme } = useThemeContext();
  const isDark = resolvedScheme === "dark";
  const theme = Colors[resolvedScheme];

  return {
    theme,
    isDark,
  };
}

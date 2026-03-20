import { useThemeContext } from "@/contexts/ThemeContext";

export function useColorScheme() {
  const { resolvedScheme } = useThemeContext();
  return resolvedScheme;
}

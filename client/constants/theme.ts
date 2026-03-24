import { Platform } from "react-native";

export const Colors = {
  light: {
    text: "#1A202C",
    textSecondary: "#4A5568",
    textTertiary: "#718096",
    buttonText: "#FFFFFF",
    tabIconDefault: "#7AACBD",
    tabIconSelected: "#0A4D68",
    link: "#0A4D68",
    backgroundRoot: "#F8FAFB",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#EDF2F7",
    backgroundTertiary: "#E2E8F0",
    primary: "#0A4D68",
    primaryLight: "#127BA3",
    accent: "#00C896",
    danger: "#E63946",
    warning: "#F59E0B",
    success: "#22C55E",
    border: "#E2E8F0",
    cardBackground: "#FFFFFF",
    inputBackground: "#EDF2F7",
  },
  dark: {
    text: "#F8FAFB",
    textSecondary: "#A0AEC0",
    textTertiary: "#718096",
    buttonText: "#FFFFFF",
    tabIconDefault: "#7AACBD",
    tabIconSelected: "#127BA3",
    link: "#127BA3",
    backgroundRoot: "#0B0F14",
    backgroundDefault: "#121821",
    backgroundSecondary: "#1E293B",
    backgroundTertiary: "#4A5568",
    primary: "#0A4D68",
    primaryLight: "#127BA3",
    accent: "#00C896",
    danger: "#E63946",
    warning: "#F59E0B",
    success: "#22C55E",
    border: "#1F2937",
    cardBackground: "#1A202C",
    inputBackground: "#2D3748",
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
  "4xl": 40,
  "5xl": 48,
  inputHeight: 48,
  buttonHeight: 52,
  pagePadding: 16,
  cardPadding: 12,
  sectionGap: 20,
};

export const Gradients = {
  primary: ["#0A4D68", "#127BA3"],
  success: ["#00C896", "#22C55E"],
};

export const Semantic = {
  profit: "#22C55E",
  loss: "#E63946",
  neutral: "#64748B",
  invested: "#64748B",
  current: "#0A4D68",
};

export const Elevation = {
  sm: {
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
};

export const BorderRadius = {
  xs: 8,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
  "2xl": 40,
  "3xl": 50,
  full: 9999,
};

export const Typography = {
  hero: {
    fontSize: 32,
    lineHeight: 40,
    fontWeight: "700" as const,
  },
  h1: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: "700" as const,
  },
  h2: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600" as const,
  },
  h3: {
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "600" as const,
  },
  h4: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "600" as const,
  },
  body: {
    fontSize: 16,
    lineHeight: 26,
    fontWeight: "400" as const,
  },
  caption: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400" as const,
  },
  small: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "400" as const,
  },
  link: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "400" as const,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: "system-ui",
    serif: "ui-serif",
    rounded: "ui-rounded",
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

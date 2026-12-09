export const palettes = {
  dark: {
    background: "#0D0D0D",
    card: "#1A1A1A",
    primary: "#B91C1C",
    accentText: "#F87171",
    gold: "#F59E0B",
    text: "#FFFFFF",
    secondaryText: "#A1A1AA",
    border: "#303030",
    input: "#262626",
    secondaryButton: "#303030",
    success: "#22C55E",
    warning: "#F59E0B",
  },
  light: {
    background: "#F4F4F5",
    card: "#FFFFFF",
    primary: "#B91C1C",
    accentText: "#991B1B",
    gold: "#B45309",
    text: "#18181B",
    secondaryText: "#52525B",
    border: "#D4D4D8",
    input: "#F4F4F5",
    secondaryButton: "#E4E4E7",
    success: "#15803D",
    warning: "#EA580C",
  },
} as const;

export type ColorScheme = keyof typeof palettes;
export type Palette = (typeof palettes)[ColorScheme];

export const colours = palettes.dark;
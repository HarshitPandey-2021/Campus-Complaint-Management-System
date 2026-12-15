
export const theme = {
  colors: {
    primary: "#0F766E",       // Deep teal
    primaryLight: "#CCFBF1",  // Soft teal
    secondary: "#1E3A8A",     // Midnight blue
    accent: "#A855F7",        // Refined violet

    background: "#F8FAFC",
    surface: "#FFFFFF",
    surfaceMuted: "#F1F5F9",

    text: "#0F172A",
    textSecondary: "#64748B",
    border: "#E2E8F0",

    success: "#059669",
    warning: "#D97706",
    error: "#DC2626",
  },

  gradients: {
    primary: "linear-gradient(135deg, #0F766E 0%, #1E3A8A 100%)",
    accent: "linear-gradient(135deg, #0F766E 0%, #A855F7 100%)",
    background: "linear-gradient(135deg, #F8FAFC 0%, #F0FDFA 100%)",
  },

  typography: {
    fontFamily: "'Inter', sans-serif",
    heading: "'Inter', sans-serif",
  },

  radius: {
    sm: "8px",
    md: "12px",
    lg: "18px",
    xl: "24px",
    full: "9999px",
  },

  shadows: {
    soft: "0 2px 10px rgba(15, 23, 42, 0.04)",
    medium: "0 8px 24px rgba(15, 23, 42, 0.08)",
    elevated: "0 16px 40px rgba(15, 23, 42, 0.10)",
  },

  transitions: {
    fast: "150ms ease",
    normal: "250ms ease",
    smooth: "350ms cubic-bezier(0.4, 0, 0.2, 1)",
  },
};

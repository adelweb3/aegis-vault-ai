import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#09090B",
        surface: "#111113",
        "surface-2": "#16161A",
        line: "#222226",
        "line-strong": "#323238",
        fg: "#FAFAFA",
        muted: "#A1A1AA",
        subtle: "#71717A",
        accent: { DEFAULT: "#10B981", soft: "rgba(16,185,129,0.10)", line: "rgba(16,185,129,0.28)" },
        warn: { DEFAULT: "#F59E0B", soft: "rgba(245,158,11,0.10)", line: "rgba(245,158,11,0.28)" },
        danger: { DEFAULT: "#EF4444", soft: "rgba(239,68,68,0.10)", line: "rgba(239,68,68,0.28)" },
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem" }],
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-ring": {
          "0%": { transform: "scale(1)", opacity: "0.6" },
          "100%": { transform: "scale(2.6)", opacity: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both",
        "pulse-ring": "pulse-ring 1.8s cubic-bezier(0.2, 0.8, 0.2, 1) infinite",
        shimmer: "shimmer 1.6s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;

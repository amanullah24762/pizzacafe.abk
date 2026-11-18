import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" }
      },
      boxShadow: { glow: "0 20px 70px -30px rgba(37, 99, 235, .55)" },
      animation: {
        "fade-up": "fade-up .45s ease-out both",
        "danger-pulse": "danger-pulse 2.2s ease-in-out infinite",
        "danger-flicker": "danger-flicker 4s linear infinite",
        "scan-line": "scan-line 3.2s linear infinite",
        "grid-drift": "grid-drift 12s linear infinite"
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "danger-pulse": { "0%, 100%": { boxShadow: "0 0 0 0 rgba(220,38,38,.08), 0 24px 100px rgba(127,29,29,.22)" }, "50%": { boxShadow: "0 0 0 8px rgba(220,38,38,.05), 0 24px 120px rgba(220,38,38,.4)" } },
        "danger-flicker": { "0%, 18%, 22%, 62%, 64%, 100%": { opacity: "1" }, "20%, 63%": { opacity: ".58" } },
        "scan-line": { from: { transform: "translateY(-120%)" }, to: { transform: "translateY(900%)" } },
        "grid-drift": { from: { backgroundPosition: "0 0" }, to: { backgroundPosition: "42px 42px" } }
      }
    }
  },
  plugins: [require("tailwindcss-animate")]
} satisfies Config;

import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  darkMode: "media",
  theme: {
    extend: {
      colors: {
        brand: { navy: "#11213E", blue: "#056FD6" },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Noto Sans Thai", "Sarabun", "sans-serif"],
      },
    },
  },
  plugins: [],
} satisfies Config;

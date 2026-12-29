/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "sans-serif"] },
      colors: {
        canvas: "#F8F7F4",
        hover:  "#F1F0ED",
        ink:    "#1A1A2E",
        muted:  "#6B7280",
        faint:  "#9CA3AF",
        line:   "#E5E4DF",
        accent: "#FF6B9D",
      },
    },
  },
  plugins: [],
}

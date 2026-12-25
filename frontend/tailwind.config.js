/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        card: "#10150f",
        card2: "#1c211a",
        /* Aksen mengikuti tema yang dipilih di Pengaturan > Umum
           (CSS variable --vity-accent, default kuning kapur #d8e04a). */
        accent: "var(--vity-accent, #d8e04a)",
        danger: "#ff453a",
      },
      fontFamily: {
        sans: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
}

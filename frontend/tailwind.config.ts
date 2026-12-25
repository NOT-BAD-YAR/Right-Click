import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        obsidian: "#070A12",
        surface: "#0F1629",
      },
      backgroundImage: {
        "hero-glow":
          "radial-gradient(ellipse 80% 50% at 50% -20%, rgba(124, 58, 237, 0.28), transparent), radial-gradient(ellipse 60% 40% at 80% 10%, rgba(6, 182, 212, 0.16), transparent)",
      },
    },
  },
  plugins: [],
};

export default config;

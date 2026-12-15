import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#0F294A",
          "navy-light": "#163A66",
          blue: "#0284C7",
          "blue-dark": "#0369A1",
        },
        sys: {
          saude: "#0D9488",
          ensino: "#2563EB",
          social: "#D97706",
          biblioteca: "#7C3AED",
        },
      },
    },
  },
  plugins: [],
};

export default config;


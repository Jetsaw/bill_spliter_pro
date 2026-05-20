import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f7f3ec",
        ink: "#0f172a"
      },
      boxShadow: {
        soft: "0 18px 50px rgba(37, 99, 235, 0.14)",
        card: "0 10px 25px rgba(15, 23, 42, 0.07)"
      }
    }
  },
  plugins: []
};

export default config;

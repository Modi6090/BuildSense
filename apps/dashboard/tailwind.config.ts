import type { Config } from "tailwindcss";

export default {
  content: { relative: true, files: ["./app/**/*.{ts,tsx}"] },
} satisfies Config;

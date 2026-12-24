import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import vercel from "@astrojs/vercel";

export default defineConfig({
  vite: { plugins: [tailwindcss()] },
  adapter: vercel(),
  output: "server",
  build: { inlineStylesheets: "always" },
  devToolbar: { enabled: false },
});

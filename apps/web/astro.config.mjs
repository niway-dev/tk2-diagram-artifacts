import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://tk2.dev",
  output: "static",
  vite: {
    build: {
      chunkSizeWarningLimit: 1000,
    },
  },
});

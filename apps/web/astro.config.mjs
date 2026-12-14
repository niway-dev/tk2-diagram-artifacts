import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://tk2.niway.dev",
  output: "static",
  vite: {
    server: {
      allowedHosts: [".ts.net", "goodspeed"],
    },
    build: {
      chunkSizeWarningLimit: 1000,
    },
  },
});

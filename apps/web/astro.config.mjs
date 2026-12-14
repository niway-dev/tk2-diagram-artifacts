import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://tk2.niway.dev",
  output: "static",
  markdown: {
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark-dimmed",
      },
      defaultColor: false,
    },
  },
  vite: {
    optimizeDeps: {
      include: ["@tk2/core > yaml", "@tk2/core > pele"],
    },
    server: {
      allowedHosts: [".ts.net", "goodspeed"],
    },
    build: {
      chunkSizeWarningLimit: 1000,
    },
  },
});

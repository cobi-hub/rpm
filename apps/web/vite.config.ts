import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

/** The hosted page runs in a sandboxed frame, so ship one classic script instead of a cross-origin module. */
const classicScript: Plugin = {
  name: "classic-script",
  enforce: "post",
  transformIndexHtml: (html) => html.replace(/<script type="module" crossorigin/g, "<script defer").replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"'),
};

export default defineConfig({
  base: "./",
  plugins: [react(), classicScript],
  resolve: { alias: { "@rpm/core": fileURLToPath(new URL("../../packages/core/src/index.ts", import.meta.url)) } },
  build: {
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { output: { format: "iife", entryFileNames: "app.js", assetFileNames: "app.[ext]" } },
  },
});

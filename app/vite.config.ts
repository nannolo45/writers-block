import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { fileURLToPath } from "node:url";
import { fontRoles } from "./fontRoles";

// The screen lives in ui/; Tauri loads the built files from dist/ (tauri.conf.json, frontendDist).
export default defineConfig({
  root: "ui",
  plugins: [svelte()],
  // 0.38.1: every font weight and italic follows Settings › Look › Text and size (fontRoles.ts)
  css: { postcss: { plugins: [fontRoles(fileURLToPath(new URL("./ui/src", import.meta.url)))] } },
  clearScreen: false,
  server: { port: 5173, strictPort: true, host: process.env.TAURI_DEV_HOST || false },
  build: { outDir: "../dist", emptyOutDir: true, target: "es2021" },
});

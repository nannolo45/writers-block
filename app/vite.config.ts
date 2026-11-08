import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// The screen lives in ui/; Tauri loads the built files from dist/ (tauri.conf.json, frontendDist).
export default defineConfig({
  root: "ui",
  plugins: [svelte()],
  clearScreen: false,
  server: { port: 5173, strictPort: true, host: process.env.TAURI_DEV_HOST || false },
  build: { outDir: "../dist", emptyOutDir: true, target: "es2021" },
});

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Relative for Vercel/preview; GH Pages uses BREW_BASE=/Apps/brewApp/dist/
  base: process.env.BREW_BASE ?? "./",
  server: { host: "127.0.0.1", port: 5173 },
  preview: { host: "127.0.0.1", port: 4173 },
});

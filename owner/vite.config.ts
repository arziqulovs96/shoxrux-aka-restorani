import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Egasi ilovasi: saytda /egasi/ manzilida ochiladi (iPhone — PWA, Android — APK ichida)
export default defineConfig({
  root: __dirname,
  base: "/egasi/",
  plugins: [
    react(),
    {
      name: "menyu-rasmlari",
      closeBundle() {
        // kassadagi taom rasmlari ilovada ham ko‘rinsin
        fs.cpSync(path.resolve(__dirname, "../public/menu"), path.resolve(__dirname, "dist/menu"), { recursive: true });
      },
    },
  ],
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? "1.0.0") },
  build: { outDir: "dist", emptyOutDir: true },
  server: { port: 5180 },
});

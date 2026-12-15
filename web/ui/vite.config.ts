import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Hasil build ditaruh di web/public/katalog sehingga dilayani oleh server PHP yang sama
// dan dibuka dari menu "Katalog" (iframe) di aplikasi utama.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  build: { outDir: "../public/katalog", emptyOutDir: true },
  server: { proxy: { "/api.php": "http://127.0.0.1:8765" } },
});

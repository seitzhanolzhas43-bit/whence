import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "./", // relative asset paths: the same build works on GitHub Pages and any static host
  plugins: [react(), tailwindcss()],
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `base: "./"` keeps the bundle portable for a static host such as GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [react()],
});

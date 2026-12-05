import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Keep the browser's Host header so the backend's cross-site check (#41)
      // also works when the site is opened from a phone on the same Wi-Fi
      "/api": { target: "http://localhost:3000", changeOrigin: false },
    },
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// En local, /api est redirigé vers FastAPI (uvicorn sur le port 8000).
// Sur Vercel, /api est servi par la fonction Python api/index.py (voir vercel.json).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});

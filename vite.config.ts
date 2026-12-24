import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { defineConfig, loadEnv } from "vite";
import { nitro } from "nitro/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  process.env.BIZMIND_AI_SERVICE_URL ??=
    env.BIZMIND_AI_SERVICE_URL || env.VITE_AI_SERVICE_URL || "http://127.0.0.1:8000";

  return {
    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,
    },
    plugins: [
      tanstackStart(),
      nitro(),
      tailwindcss(),
      // TanStack Start must be registered before the React Vite plugin.
      react(),
      tsconfigPaths(),
    ],
  };
});

import { createFileRoute } from "@tanstack/react-router";
import { proxyGetAi } from "@/server/ai-proxy";

export const Route = createFileRoute("/api/health")({
  server: { handlers: { GET: async () => proxyGetAi("/health") } },
});

import { createFileRoute } from "@tanstack/react-router";
import { proxyJsonToAi } from "@/server/ai-proxy";

export const Route = createFileRoute("/api/chat")({
  server: { handlers: { POST: async ({ request }) => proxyJsonToAi(request, "/api/chat") } },
});

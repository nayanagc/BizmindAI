import { createFileRoute } from "@tanstack/react-router";
import { proxyFormToAi } from "@/server/ai-proxy";

export const Route = createFileRoute("/api/upload")({
  server: { handlers: { POST: async ({ request }) => proxyFormToAi(request, "/api/ocr/extract") } },
});

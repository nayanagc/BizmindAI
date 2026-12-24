/**
 * Legacy generic API helper. The active AI integration uses ai-api.service.ts
 * and same-origin TanStack server routes (/api/anomaly, /api/chat, etc.).
 * Do not call FastAPI directly from the browser; the server proxy avoids CORS
 * and keeps the local processing-service URL out of frontend code.
 */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

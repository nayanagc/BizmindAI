const AI_SERVICE_URL = (
  process.env.BIZMIND_AI_SERVICE_URL ||
  process.env.VITE_AI_SERVICE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/$/, "");


function jsonError(detail: string, status: number) {
  return Response.json({ detail, service: AI_SERVICE_URL }, { status });
}

async function forwardToAi(
  path: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const upstream = await fetch(`${AI_SERVICE_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
    const payload = await upstream.text();
    return new Response(payload, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") || "application/json; charset=utf-8" },
    });
  } catch (error) {
    console.error(`[BizMind AI proxy] ${init.method || "GET"} ${path} failed:`, error);
    if (controller.signal.aborted) {
      return jsonError(
        `The local Python service did not respond within ${Math.round(timeoutMs / 1000)} seconds. Check the backend terminal for errors and try a smaller date range or dataset.`,
        504,
      );
    }
    const reason = error instanceof Error ? error.message : String(error);
    return jsonError(
      `Cannot connect to the local FastAPI service at ${AI_SERVICE_URL}. Start the backend with: uvicorn app.main:app --reload --host 127.0.0.1 --port 8000. Connection detail: ${reason}`,
      503,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function proxyGetAi(path: string) {
  return forwardToAi(path, { method: "GET" }, 15_000);
}

export async function proxyJsonToAi(request: Request, path: string) {
  try {
    const body = await request.text();
    return forwardToAi(path, {
      method: "POST",
      headers: { "Content-Type": request.headers.get("content-type") || "application/json" },
      body,
    }, path.includes("anomaly") ? 150_000 : 90_000);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return jsonError(`Could not read the request sent to the local AI service: ${reason}`, 400);
  }
}

export async function proxyFormToAi(request: Request, path: string) {
  try {
    const form = await request.formData();
    return forwardToAi(path, { method: "POST", body: form }, 120_000);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return jsonError(`Could not forward the uploaded document to the local OCR service: ${reason}`, 400);
  }
}

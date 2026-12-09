import { NextRequest } from "next/server";

export const maxDuration = 30;

const ENV_API = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") || "";
const ENV_NGROK = process.env.NEXT_PUBLIC_NGROK_URL?.trim().replace(/\/$/, "") || "";
const DEFAULT_CLOUD_RUN = "https://phagusynth-backend-757402049146.europe-west1.run.app";
const DEFAULT_NGROK = "https://irreproachably-pure-jazmine.ngrok-free.dev";

function isAllowedProbeTarget(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const origin = parsed.origin.replace(/\/$/, "");
    if (origin === DEFAULT_CLOUD_RUN || origin === DEFAULT_NGROK) return true;
    if (ENV_API && origin === new URL(ENV_API).origin.replace(/\/$/, "")) return true;
    if (ENV_NGROK && origin === new URL(ENV_NGROK).origin.replace(/\/$/, "")) return true;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return true;
    if (host.endsWith(".run.app") || host.endsWith(".ngrok-free.dev") || host.endsWith(".ngrok.io")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const target = req.nextUrl.searchParams.get("target")?.trim().replace(/\/$/, "");
  if (!target || !isAllowedProbeTarget(target)) {
    return Response.json(
      { online: false, error: "Invalid or disallowed probe target" },
      { status: 200 }
    );
  }

  const isWake = req.nextUrl.searchParams.get("wake") === "1";
  const timeoutMs = isWake ? 9500 : 5000;

  const startedAt = Date.now();
  try {
    const res = await fetch(`${target}/api/health`, {
      method: "GET",
      headers: {
        "ngrok-skip-browser-warning": "true",
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const latencyMs = Date.now() - startedAt;
    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("application/json")) {
      return Response.json(
        {
          online: false,
          latency_ms: latencyMs,
          error: `HTTP ${res.status}`,
        },
        { status: 200 }
      );
    }

    const data = (await res.json()) as {
      status?: string;
      telemetry?: Record<string, unknown>;
      models?: unknown[];
    };

    if (data?.status !== "ok") {
      return Response.json(
        {
          online: false,
          latency_ms: latencyMs,
          error: "Health payload status was not ok",
        },
        { status: 200 }
      );
    }

    return Response.json(
      {
        online: true,
        latency_ms: latencyMs,
        telemetry: data.telemetry ?? null,
        models: data.models ?? [],
      },
      { status: 200 }
    );
  } catch (err) {
    return Response.json(
      {
        online: false,
        latency_ms: Date.now() - startedAt,
        error: err instanceof Error ? err.message : "Unreachable",
      },
      { status: 200 }
    );
  }
}

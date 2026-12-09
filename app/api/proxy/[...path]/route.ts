import { NextRequest } from "next/server";

export const maxDuration = 60;

const ENV_API = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") || "";
const ENV_NGROK = process.env.NEXT_PUBLIC_NGROK_URL?.trim().replace(/\/$/, "") || "";
const DEFAULT_UPSTREAM =
  ENV_API || "https://phagusynth-backend-757402049146.europe-west1.run.app";
const DEFAULT_NGROK = "https://irreproachably-pure-jazmine.ngrok-free.dev";

function isAllowedUpstream(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    const origin = parsed.origin.replace(/\/$/, "");
    if (origin === DEFAULT_UPSTREAM || origin === DEFAULT_NGROK) return true;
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

async function forward(req: NextRequest, pathSegments: string[]) {
  const headerTarget = req.headers.get("x-phagusynth-target")?.trim().replace(/\/$/, "");
  const queryTarget = req.nextUrl.searchParams.get("__target")?.trim().replace(/\/$/, "");
  const rawTarget = headerTarget || queryTarget;
  const upstreamBase =
    rawTarget && isAllowedUpstream(rawTarget) ? rawTarget : DEFAULT_UPSTREAM;

  const targetUrl = new URL(`${upstreamBase}/${pathSegments.join("/")}`);
  const cleanSearch = new URLSearchParams(req.nextUrl.search);
  cleanSearch.delete("__target");
  const searchStr = cleanSearch.toString();
  targetUrl.search = searchStr ? `?${searchStr}` : "";

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  // Bypass ngrok free-tier HTML interstitial warning page for API, image, and download requests
  headers.set("ngrok-skip-browser-warning", "true");

  const method = req.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await req.arrayBuffer();

  let upstreamResp: Response | null = null;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      upstreamResp = await fetch(targetUrl.toString(), {
        method,
        headers,
        body,
        cache: "no-store",
      });
      break;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  if (!upstreamResp) {
    return Response.json(
      { detail: `Upstream backend request failed: ${String(lastErr)}` },
      { status: 502 }
    );
  }

  const respHeaders = new Headers();
  for (const key of ["content-type", "content-disposition", "cache-control"]) {
    const val = upstreamResp.headers.get(key);
    if (val) respHeaders.set(key, val);
  }

  return new Response(upstreamResp.body, {
    status: upstreamResp.status,
    headers: respHeaders,
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return forward(req, path);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  return forward(req, path);
}

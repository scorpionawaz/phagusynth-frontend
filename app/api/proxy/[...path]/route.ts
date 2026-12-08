import { NextRequest } from "next/server";

export const maxDuration = 60;

const DEFAULT_UPSTREAM =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
  "https://phagusynth-backend-757402049146.europe-west1.run.app";

async function forward(req: NextRequest, pathSegments: string[]) {
  const cleanTarget = req.headers.get("x-phagusynth-target")?.trim().replace(/\/$/, "");
  const upstreamBase =
    cleanTarget && /^https?:\/\//i.test(cleanTarget) ? cleanTarget : DEFAULT_UPSTREAM;

  const targetUrl = new URL(`${upstreamBase}/${pathSegments.join("/")}`);
  targetUrl.search = req.nextUrl.search;

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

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
      { detail: `Upstream Cloud Run request failed: ${String(lastErr)}` },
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

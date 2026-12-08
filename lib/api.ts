import type {
  AnalyticsSummary,
  ArenaStreamState,
  BatchJobState,
  PhysicsParams,
  PreviewResponse,
  SavedBatchRecord,
  TelemetrySnapshot,
  VLMModelInfo,
} from "./types";

const USE_LOCAL_BACKEND = process.env.NEXT_PUBLIC_USE_LOCAL_BACKEND === "true";
const ENV_API = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") || "";
const DEFAULT_REMOTE_API = "https://phagusynth-backend-757402049146.europe-west1.run.app";
const BACKEND_PORT = process.env.NEXT_PUBLIC_BACKEND_PORT || "8000";
const STORAGE_KEY = "phagusynth_api_url";

function sanitizeUrl(url: string): string {
  return url.trim().replace(/\/$/, "");
}

export function getRuntimeOverrideUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    const params = new URLSearchParams(window.location.search);
    const qp = params.get("api");
    if (qp && /^https?:\/\//i.test(qp)) {
      const clean = sanitizeUrl(qp);
      window.localStorage.setItem(STORAGE_KEY, clean);
      return clean;
    }
    const saved = window.localStorage.getItem(STORAGE_KEY) || "";
    return saved && /^https?:\/\//i.test(saved) ? sanitizeUrl(saved) : "";
  } catch {
    return "";
  }
}

export function setRuntimeApiBase(url: string): void {
  if (typeof window === "undefined") return;
  const clean = sanitizeUrl(url);
  if (clean && /^https?:\/\//i.test(clean)) {
    window.localStorage.setItem(STORAGE_KEY, clean);
  }
}

export function clearRuntimeApiBase(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function isRemoteHttpsWithoutBackend(): boolean {
  if (typeof window === "undefined") return false;
  if (ENV_API || DEFAULT_REMOTE_API || getRuntimeOverrideUrl()) return false;
  const host = window.location.hostname;
  return (
    window.location.protocol === "https:" &&
    host !== "localhost" &&
    host !== "127.0.0.1"
  );
}

export function getApiBase(): string {
  const override = getRuntimeOverrideUrl();
  if (override) return override;
  if (USE_LOCAL_BACKEND) {
    if (typeof window !== "undefined" && window.location?.hostname) {
      return `${window.location.protocol}//${window.location.hostname}:${BACKEND_PORT}`;
    }
    return `http://127.0.0.1:${BACKEND_PORT}`;
  }
  return ENV_API || DEFAULT_REMOTE_API;
}

export function getWsBase(): string {
  const base = getApiBase();
  if (!base) return "";
  return base.replace(/^http/, "ws");
}

export function assetUrl(path: string): string {
  if (!path) return "";
  if (path.startsWith("http") || path.startsWith("data:")) return path;
  const base = getApiBase();
  if (!base) return path;
  return `${base}${path.startsWith("/") ? "" : "/"}${path}`;
}

function requireApiBase(): string {
  const base = getApiBase();
  if (!base) {
    throw new Error(
      "Cloud Run backend URL not configured. Set NEXT_PUBLIC_API_URL in Vercel or click API in the top bar."
    );
  }
  return base;
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const base = requireApiBase();
  const normPath = path.startsWith("/") ? path : `/${path}`;
  try {
    return await fetch(`${base}${normPath}`, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    // Browser CORS block (e.g. custom Vercel domain) or transient cold-start network drop:
    // automatically retry through same-origin Next.js proxy route on Vercel.
    if (typeof window !== "undefined" && !USE_LOCAL_BACKEND) {
      const proxyHeaders = new Headers(init?.headers);
      proxyHeaders.set("x-phagusynth-target", base);
      return await fetch(`/api/proxy${normPath}`, {
        ...init,
        headers: proxyHeaders,
      });
    }
    throw err;
  }
}

export async function fetchHealth(): Promise<{
  status: string;
  device: string;
  moderngl: Record<string, unknown>;
  telemetry: TelemetrySnapshot;
  models: VLMModelInfo[];
}> {
  const res = await apiFetch("/api/health", { cache: "no-store" });
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

export async function generatePreview(
  physics: PhysicsParams,
  seed?: number,
  signal?: AbortSignal
): Promise<PreviewResponse> {
  const res = await apiFetch("/api/preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ physics, seed: seed ?? null, include_aux: true }),
    signal,
  });
  if (!res.ok) throw new Error(`Preview failed: ${res.status}`);
  return res.json();
}

export async function startBatchJob(
  count: number,
  physics: PhysicsParams,
  chunkSize: number = 16,
  saveAllImages: boolean = true
): Promise<{ batch_id: string; status: string; total: number }> {
  const res = await apiFetch("/api/batches/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      count,
      chunk_size: chunkSize,
      physics,
      randomize_physics: true,
      save_all_images: saveAllImages,
    }),
  });
  if (!res.ok) throw new Error(`Batch start failed: ${res.status}`);
  return res.json();
}

export async function listBatches(): Promise<{ batches: SavedBatchRecord[] }> {
  const res = await apiFetch("/api/batches", { cache: "no-store" });
  if (!res.ok) throw new Error(`List batches failed: ${res.status}`);
  return res.json();
}

export function getBatchZipUrl(batchId: string): string {
  return `${getApiBase()}/api/batches/${encodeURIComponent(batchId)}/download`;
}

export function getBatchTasksJsonlUrl(batchId: string): string {
  return `${getApiBase()}/api/batches/${encodeURIComponent(batchId)}/tasks.jsonl`;
}

export function getAnalyticsExportUrl(format: "csv" | "json", runId?: string): string {
  const params = new URLSearchParams({ format });
  if (runId) params.set("run_id", runId);
  return `${getApiBase()}/api/analytics/export?${params.toString()}`;
}

export async function downloadSinglePreviewZip(
  physics: PhysicsParams,
  seed: number,
  recipeId: string
): Promise<void> {
  const res = await apiFetch("/api/preview/download-zip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ physics, seed, include_aux: true }),
  });
  if (!res.ok) throw new Error(`Preview export failed: ${res.status}`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `phagusynth_${recipeId}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function getBatchStatus(batchId: string): Promise<BatchJobState> {
  const res = await apiFetch(`/api/batches/${encodeURIComponent(batchId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Batch status failed: ${res.status}`);
  return res.json();
}

export async function verifyArenaKey(
  provider: string,
  apiKey: string
): Promise<{ valid: boolean; provider: string; detail: string }> {
  const res = await apiFetch("/api/arena/verify-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, api_key: apiKey }),
  });
  if (!res.ok) throw new Error(`Key verification failed: ${res.status}`);
  return res.json();
}

export async function startArenaRun(payload: {
  models: string[];
  num_strips: number;
  physics_mode: "degradation_sweep" | "custom";
  custom_physics?: PhysicsParams;
  api_keys?: Record<string, string>;
}): Promise<{ run_id: string; status: string; models: string[] }> {
  const res = await apiFetch("/api/arena/start", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Arena start failed: ${res.status}`);
  return res.json();
}

export async function getArenaStatus(runId: string): Promise<ArenaStreamState> {
  const res = await apiFetch(`/api/arena/${encodeURIComponent(runId)}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Arena status failed: ${res.status}`);
  return res.json();
}

export async function fetchAnalytics(): Promise<AnalyticsSummary> {
  const res = await apiFetch("/api/analytics", { cache: "no-store" });
  if (!res.ok) throw new Error(`Analytics fetch failed: ${res.status}`);
  return res.json();
}

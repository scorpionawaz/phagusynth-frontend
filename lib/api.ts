import type {
  AnalyticsSummary,
  ArenaStreamState,
  BatchJobState,
  ComputeServerConfig,
  ComputeServerId,
  ComputeServerState,
  PhysicsParams,
  PreviewResponse,
  SavedBatchRecord,
  TelemetrySnapshot,
  VLMModelInfo,
} from "./types";

const USE_LOCAL_BACKEND = process.env.NEXT_PUBLIC_USE_LOCAL_BACKEND === "true";
const ENV_API = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") || "";
const ENV_NGROK = process.env.NEXT_PUBLIC_NGROK_URL?.trim().replace(/\/$/, "") || "";
const DEFAULT_REMOTE_API =
  "https://phagusynth-backend-757402049146.asia-south1.run.app";
const DEFAULT_NGROK_API =
  "https://irreproachably-pure-jazmine.ngrok-free.dev";
const BACKEND_PORT = process.env.NEXT_PUBLIC_BACKEND_PORT || "8000";

function resolveLocalBackendUrl(): string {
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:${BACKEND_PORT}`;
  }
  return `http://127.0.0.1:${BACKEND_PORT}`;
}

export function formatGpuName(raw?: string | null): string {
  if (!raw) return "";
  return raw
    .replace(/\s+Laptop\s+GPU\b/gi, "")
    .replace(/\s+Laptop\b/gi, "")
    .trim();
}

export function isLocalStartupMode(): boolean {
  return USE_LOCAL_BACKEND;
}

export function isLocalHostClient(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1";
}

export function getComputeServerCatalog(): ComputeServerConfig[] {
  return [
    {
      id: "ngrok",
      shortName: "NVIDIA RTX 3050 Ti",
      label: "NVIDIA GeForce RTX 3050 Ti · CUDA Node",
      hardwareSpec: "Intel i7-12650H · 16 GB RAM · NVIDIA RTX 3050 Ti",
      description:
        "Priority #1 free GPU node over secure HTTPS tunnel — connects first whenever live.",
      url: ENV_NGROK || DEFAULT_NGROK_API,
      isTunnel: true,
    },
    {
      id: "local",
      shortName: "Local Workstation",
      label: "Local CUDA Workstation (FastAPI :8000)",
      hardwareSpec: "Direct Host GPU / CPU via .\\start.ps1",
      description:
        "Zero-overhead local workstation runtime when launched via .\\start.ps1.",
      url: resolveLocalBackendUrl(),
      isTunnel: false,
    },
    {
      id: "cloudrun",
      shortName: "Google Cloud Run",
      label: "Google Cloud Run · Standby CPU",
      hardwareSpec: "1 GB RAM · 2 vCPU · asia-south1 Mumbai (No GCP GPU)",
      description:
        "CPU-only serverless fallback in asia-south1 Mumbai (GCP GPU service unavailable in this region) — requires confirmation (~₹12–17/req).",
      url: ENV_API || DEFAULT_REMOTE_API,
      isTunnel: false,
    },
  ];
}

// Never select or ping Cloud Run automatically without explicit user confirmation
let activeServerId: ComputeServerId | null = USE_LOCAL_BACKEND ? "local" : null;
let cloudAuthorized = false;
const serverListeners = new Set<(id: ComputeServerId | null) => void>();

export function getActiveServerId(): ComputeServerId | null {
  return activeServerId;
}

export function isCloudAuthorized(): boolean {
  return cloudAuthorized;
}

export function setActiveServerId(
  id: ComputeServerId | null,
  allowCloud: boolean = false
): void {
  if (id === "cloudrun" && !allowCloud && !cloudAuthorized) {
    return;
  }
  if (id === "cloudrun") {
    cloudAuthorized = true;
  } else {
    cloudAuthorized = false;
  }
  if (activeServerId === id) return;
  activeServerId = id;
  for (const listener of serverListeners) {
    listener(id);
  }
}

export function subscribeActiveServer(
  cb: (id: ComputeServerId | null) => void
): () => void {
  serverListeners.add(cb);
  return () => {
    serverListeners.delete(cb);
  };
}

export function getActiveServerConfig(): ComputeServerConfig | null {
  if (!activeServerId) return null;
  if (activeServerId === "cloudrun" && !cloudAuthorized) return null;
  const catalog = getComputeServerCatalog();
  return catalog.find((s) => s.id === activeServerId) ?? null;
}

export function getInitialServerStates(): Record<
  ComputeServerId,
  ComputeServerState
> {
  const catalog = getComputeServerCatalog();
  const map = {} as Record<ComputeServerId, ComputeServerState>;
  for (const cfg of catalog) {
    if (cfg.id === "cloudrun") {
      // Cloud Run starts strictly locked in standby — zero requests sent unless user confirms
      map[cfg.id] = {
        config: cfg,
        status: "standby",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: "Confirmation required before waking Cloud Run",
      };
    } else {
      map[cfg.id] = {
        config: cfg,
        status: "checking",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
      };
    }
  }
  return map;
}

export async function probeFreeGpuServer(
  cfg: ComputeServerConfig
): Promise<ComputeServerState> {
  // Guard: never contact Cloud Run during automatic / background probes
  if (cfg.id === "cloudrun") {
    return {
      config: cfg,
      status: "standby",
      latencyMs: null,
      detectedDevice: null,
      cudaAvailable: false,
      reason: "Confirmation required before waking Cloud Run",
    };
  }

  if (cfg.id === "local") {
    if (!USE_LOCAL_BACKEND && !isLocalHostClient()) {
      return {
        config: cfg,
        status: "offline",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: "Run .\\start.ps1 locally to enable",
      };
    }

    const startedAt = Date.now();
    try {
      const res = await fetch(`${cfg.url}/api/health`, {
        cache: "no-store",
        signal: AbortSignal.timeout(2500),
      });
      const latencyMs = Date.now() - startedAt;
      if (!res.ok) {
        return {
          config: cfg,
          status: "offline",
          latencyMs,
          detectedDevice: null,
          cudaAvailable: false,
          reason: `HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        status?: string;
        telemetry?: TelemetrySnapshot;
      };
      if (data?.status !== "ok") {
        return {
          config: cfg,
          status: "offline",
          latencyMs,
          detectedDevice: null,
          cudaAvailable: false,
          reason: "Invalid health payload",
        };
      }
      return {
        config: cfg,
        status: "online",
        latencyMs,
        detectedDevice: formatGpuName(data.telemetry?.device_name) || null,
        cudaAvailable: Boolean(data.telemetry?.cuda_available),
      };
    } catch {
      return {
        config: cfg,
        status: "offline",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: "Port 8000 not running locally",
      };
    }
  }

  // Remote RTX 3050 Ti ngrok node: probe via Next.js /api/probe
  try {
    const res = await fetch(
      `/api/probe?target=${encodeURIComponent(cfg.url)}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(6000),
      }
    );
    if (!res.ok) {
      return {
        config: cfg,
        status: "offline",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: `Probe HTTP ${res.status}`,
      };
    }
    const data = (await res.json()) as {
      online?: boolean;
      latency_ms?: number | null;
      telemetry?: TelemetrySnapshot | null;
      error?: string;
    };
    if (!data?.online) {
      return {
        config: cfg,
        status: "offline",
        latencyMs: data?.latency_ms ?? null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: data?.error || "Node offline",
      };
    }
    return {
      config: cfg,
      status: "online",
      latencyMs: data.latency_ms ?? null,
      detectedDevice:
        formatGpuName(data.telemetry?.device_name) || "NVIDIA GeForce RTX 3050 Ti",
      cudaAvailable: Boolean(data.telemetry?.cuda_available),
    };
  } catch {
    return {
      config: cfg,
      status: "offline",
      latencyMs: null,
      detectedDevice: null,
      cudaAvailable: false,
      reason: "Node offline",
    };
  }
}

export async function probeAllFreeGpuServers(
  prevCloudState?: ComputeServerState
): Promise<Record<ComputeServerId, ComputeServerState>> {
  const catalog = getComputeServerCatalog();
  const gpuConfigs = catalog.filter((cfg) => cfg.id !== "cloudrun");
  const cloudCfg = catalog.find((cfg) => cfg.id === "cloudrun")!;

  const results = await Promise.all(
    gpuConfigs.map((cfg) => probeFreeGpuServer(cfg))
  );
  const map = {} as Record<ComputeServerId, ComputeServerState>;
  for (const r of results) {
    map[r.config.id] = r;
  }

  // Preserve Cloud Run state untouched — NEVER probe Cloud Run automatically
  map.cloudrun =
    prevCloudState ??
    ({
      config: cloudCfg,
      status: "standby",
      latencyMs: null,
      detectedDevice: null,
      cudaAvailable: false,
      reason: "Confirmation required before waking Cloud Run",
    } satisfies ComputeServerState);

  return map;
}

/**
 * Explicitly ping Google Cloud Run ONLY after the user confirms switching to Cloud Run.
 * Retries once on cold-start delay before reporting failure.
 */
export async function probeCloudRunAfterConfirmation(): Promise<{
  state: ComputeServerState;
  telemetry: TelemetrySnapshot | null;
  models: VLMModelInfo[];
}> {
  const catalog = getComputeServerCatalog();
  const cloudCfg = catalog.find((cfg) => cfg.id === "cloudrun")!;

  let lastError = "Cloud Run failed to respond";
  let lastLatency: number | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(
        `/api/probe?target=${encodeURIComponent(cloudCfg.url)}&wake=1`,
        {
          cache: "no-store",
          signal: AbortSignal.timeout(11000),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          online?: boolean;
          latency_ms?: number | null;
          telemetry?: TelemetrySnapshot | null;
          models?: VLMModelInfo[];
          error?: string;
        };
        lastLatency = data?.latency_ms ?? null;
        if (data?.online) {
          return {
            state: {
              config: cloudCfg,
              status: "online",
              latencyMs: lastLatency,
              detectedDevice: "Google Cloud Run · 1 GB RAM · 2 vCPU",
              cudaAvailable: false,
            },
            telemetry: data.telemetry ?? null,
            models: Array.isArray(data.models) ? data.models : [],
          };
        }
        if (data?.error) lastError = data.error;
      } else {
        lastError = `Probe HTTP ${res.status}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Connection timeout";
    }
    if (attempt === 0) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }

  return {
    state: {
      config: cloudCfg,
      status: "offline",
      latencyMs: lastLatency,
      detectedDevice: null,
      cudaAvailable: false,
      reason: lastError,
    },
    telemetry: null,
    models: [],
  };
}

export function resolvePreferredFreeGpuId(
  states: Record<ComputeServerId, ComputeServerState>
): ComputeServerId | null {
  const preferLocal = USE_LOCAL_BACKEND || isLocalHostClient();

  if (preferLocal && states.local?.status === "online" && states.local.cudaAvailable) {
    return "local";
  }
  if (states.ngrok?.status === "online") {
    return "ngrok";
  }
  if (preferLocal && states.local?.status === "online") {
    return "local";
  }
  // Never auto-select Cloud Run — return null until user explicitly confirms Cloud Run
  return null;
}

export function isRemoteHttpsWithoutBackend(): boolean {
  return false;
}

export function getApiBase(): string {
  return getActiveServerConfig()?.url ?? "";
}

export function getWsBase(): string {
  const base = getApiBase();
  if (!base) return "";
  return base.replace(/^http/, "ws");
}

function proxiedOrDirectUrl(normPath: string): string {
  const cfg = getActiveServerConfig();
  if (!cfg?.url) return "";
  if (typeof window !== "undefined" && cfg.isTunnel) {
    const sep = normPath.includes("?") ? "&" : "?";
    return `/api/proxy${normPath}${sep}__target=${encodeURIComponent(cfg.url)}`;
  }
  return `${cfg.url}${normPath}`;
}

export function assetUrl(path: string): string {
  if (!path) return "";
  if (path.startsWith("http") || path.startsWith("data:")) return path;
  const norm = path.startsWith("/") ? path : `/${path}`;
  return proxiedOrDirectUrl(norm);
}

function requireActiveServer(): ComputeServerConfig {
  const cfg = getActiveServerConfig();
  if (!cfg) {
    throw new Error(
      "No compute server connected yet — wait for RTX 3050 Ti / Local GPU or confirm Google Cloud Run."
    );
  }
  return cfg;
}

async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const cfg = requireActiveServer();
  const base = cfg.url;
  const normPath = path.startsWith("/") ? path : `/${path}`;

  const directHeaders = new Headers(init?.headers);
  if (cfg.isTunnel) {
    directHeaders.set("ngrok-skip-browser-warning", "true");
  }

  try {
    const res = await fetch(`${base}${normPath}`, {
      ...init,
      headers: directHeaders,
    });
    if (
      typeof window !== "undefined" &&
      cfg.isTunnel &&
      (res.headers.get("content-type") || "").includes("text/html")
    ) {
      throw new Error("Ngrok interstitial HTML response");
    }
    return res;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    if (typeof window !== "undefined" && cfg.id !== "local") {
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
  return proxiedOrDirectUrl(`/api/batches/${encodeURIComponent(batchId)}/download`);
}

export function getBatchTasksJsonlUrl(batchId: string): string {
  return proxiedOrDirectUrl(`/api/batches/${encodeURIComponent(batchId)}/tasks.jsonl`);
}

export function getAnalyticsExportUrl(format: "csv" | "json", runId?: string): string {
  const params = new URLSearchParams({ format });
  if (runId) params.set("run_id", runId);
  return proxiedOrDirectUrl(`/api/analytics/export?${params.toString()}`);
}

export function getArenaReportUrl(runId: string): string {
  return proxiedOrDirectUrl(`/api/arena/${encodeURIComponent(runId)}/report`);
}

export function getArenaPdfReportUrl(runId: string): string {
  return proxiedOrDirectUrl(`/api/arena/${encodeURIComponent(runId)}/report.pdf`);
}

export function getArenaAssetUrl(relPath: string): string {
  if (!relPath) return "";
  if (relPath.startsWith("http://") || relPath.startsWith("https://") || relPath.startsWith("data:")) {
    return relPath;
  }
  const normalized = relPath.startsWith("/") ? relPath : `/${relPath}`;
  return proxiedOrDirectUrl(normalized);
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
): Promise<{
  valid: boolean;
  provider: string;
  detail: string;
  models?: import("./types").GeminiAvailableModel[];
  excluded_count?: number;
}> {
  const res = await apiFetch("/api/arena/verify-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider, api_key: apiKey }),
  });
  if (!res.ok) throw new Error(`Key verification failed: ${res.status}`);
  return res.json();
}

export async function fetchGeminiAvailableModels(
  apiKey?: string,
  useServerEnv = true
): Promise<import("./types").GeminiModelsDiscoveryResponse> {
  const payload: Record<string, unknown> = { use_server_env: useServerEnv };
  if (apiKey !== undefined && apiKey.trim().length > 0) {
    payload.api_key = apiKey.trim();
  }
  const res = await apiFetch("/api/arena/gemini-models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Gemini model discovery failed: ${res.status}`);
  return res.json();
}

export async function startArenaRun(payload: {
  models: string[];
  num_strips: number;
  images_per_call?: number;
  benchmark_mode: "cost_saving" | "express";
  physics_mode: "degradation_sweep" | "custom";
  custom_physics?: PhysicsParams;
  task_categories?: string[];
  api_keys?: Record<string, string>;
}): Promise<{
  run_id: string;
  status: string;
  models: string[];
  benchmark_mode?: string;
  num_strips?: number;
  images_per_call?: number;
}> {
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

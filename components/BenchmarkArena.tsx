"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  Shield,
  ShieldCheck,
  Swords,
  Terminal,
  XCircle,
  Zap,
} from "lucide-react";
import {
  fetchGeminiAvailableModels,
  getAnalyticsExportUrl,
  getArenaAssetUrl,
  getArenaPdfReportUrl,
  getArenaReportUrl,
  getArenaStatus,
  getWsBase,
  startArenaRun,
  verifyArenaKey,
} from "@/lib/api";
import type {
  ArenaScanSummary,
  ArenaStreamState,
  GeminiAvailableModel,
  PhysicsParams,
  VLMModelInfo,
} from "@/lib/types";
import { XRayOverlayCanvas } from "./XRayOverlayCanvas";

interface BenchmarkArenaProps {
  availableModels: VLMModelInfo[];
  studioPhysics?: PhysicsParams;
  onRunCompleted?: () => void;
}

const DEFAULT_TEST_TASKS: Array<{ id: string; label: string }> = [
  { id: "glare_micro_ocr", label: "Glare Micro-OCR" },
  { id: "spatial_counting", label: "Spatial Counting" },
  { id: "dosage_safety", label: "Dosage Safety" },
  { id: "spatial_grounding", label: "2D Spatial Grounding" },
];

export function BenchmarkArena({
  availableModels,
  studioPhysics,
  onRunCompleted,
}: BenchmarkArenaProps) {
  const [benchmarkMode, setBenchmarkMode] = useState<"cost_saving" | "express">(
    "cost_saving"
  );
  const [expressModels, setExpressModels] = useState<string[]>([
    "gemini-3.5-flash-lite",
    "gpt-4o",
    "claude-3-7-sonnet",
    "qwen2.5-vl-72b",
  ]);
  const [numStrips, setNumStrips] = useState<number>(15);
  const [imagesPerCall, setImagesPerCall] = useState<number>(5);
  const [selectedTasks, setSelectedTasks] = useState<string[]>(
    DEFAULT_TEST_TASKS.map((t) => t.id)
  );
  const [physicsMode, setPhysicsMode] = useState<"degradation_sweep" | "custom">(
    "degradation_sweep"
  );
  const [showKeyDrawer, setShowKeyDrawer] = useState<boolean>(false);
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({
    gemini: "",
    openai: "",
    anthropic: "",
    qwen: "",
  });
  const [selectedGeminiModel, setSelectedGeminiModel] = useState<string>(
    "gemini-3.5-flash-lite"
  );
  const [geminiModels, setGeminiModels] = useState<GeminiAvailableModel[]>([]);
  const [geminiDiscovery, setGeminiDiscovery] = useState<{
    loading: boolean;
    configured: boolean;
    key_source: "server_env" | "session_input" | "none";
    valid?: boolean;
    detail?: string;
    excluded_count?: number;
  }>({ loading: false, configured: false, key_source: "none" });
  const [keyStatus, setKeyStatus] = useState<
    Record<string, { checking?: boolean; valid?: boolean; detail?: string }>
  >({});

  const [running, setRunning] = useState<boolean>(false);
  const [stream, setStream] = useState<ArenaStreamState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reportFilter, setReportFilter] = useState<"all" | "failed" | "passed">("all");
  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopSync = () => {
    wsRef.current?.close();
    wsRef.current = null;
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  const selectGeminiModel = (modelId: string) => {
    setSelectedGeminiModel(modelId);
    setExpressModels((prev) => {
      const hasAnyGemini = prev.some((m) => m.startsWith("gemini-"));
      if (!hasAnyGemini) return prev;
      return prev.map((m) => (m.startsWith("gemini-") ? modelId : m));
    });
  };

  const applyDiscoveredGeminiModels = (
    models: GeminiAvailableModel[],
    valid: boolean
  ) => {
    setGeminiModels(models);
    if (valid && models.length > 0) {
      setSelectedGeminiModel((curr) => {
        const nextId = models.some((m) => m.id === curr) ? curr : models[0].id;
        setExpressModels((prev) =>
          prev.some((m) => m.startsWith("gemini-"))
            ? prev.map((m) => (m.startsWith("gemini-") ? nextId : m))
            : prev
        );
        return nextId;
      });
    }
  };

  const loadGeminiModels = async (keyOverride?: string, useServerEnv = true) => {
    setGeminiDiscovery((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetchGeminiAvailableModels(keyOverride, useServerEnv);
      setGeminiDiscovery({
        loading: false,
        configured: res.configured,
        key_source: res.key_source,
        valid: res.valid,
        detail: res.detail,
        excluded_count: res.excluded_count,
      });
      applyDiscoveredGeminiModels(res.models || [], res.valid);
    } catch (err) {
      setGeminiDiscovery({
        loading: false,
        configured: false,
        key_source: "none",
        valid: false,
        detail: err instanceof Error ? err.message : "Failed to load Gemini models",
        excluded_count: 0,
      });
      setGeminiModels([]);
    }
  };

  useEffect(() => {
    let initialGeminiKey = "";
    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem("phagusynth_arena_keys");
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, string>;
          initialGeminiKey = (parsed.gemini || "").trim();
          const id = window.requestAnimationFrame(() =>
            setApiKeys((prev) => ({ ...prev, ...parsed }))
          );
          void loadGeminiModels(initialGeminiKey || undefined, true);
          return () => {
            window.cancelAnimationFrame(id);
            stopSync();
          };
        }
      } catch {
        // ignore storage parse failure
      }
    }
    void loadGeminiModels(initialGeminiKey || undefined, true);
    return () => {
      stopSync();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateProviderKey = (provider: string, value: string) => {
    setApiKeys((prev) => {
      const next = { ...prev, [provider]: value };
      if (typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem("phagusynth_arena_keys", JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
    setKeyStatus((prev) => ({ ...prev, [provider]: {} }));
  };

  const handleVerifyKey = async (provider: string) => {
    const val = (apiKeys[provider] || "").trim();
    if (!val) {
      if (provider === "gemini") {
        await loadGeminiModels(undefined, true);
        return;
      }
      setKeyStatus((prev) => ({
        ...prev,
        [provider]: { valid: false, detail: "Paste a key first" },
      }));
      return;
    }
    setKeyStatus((prev) => ({ ...prev, [provider]: { checking: true } }));
    try {
      const res = await verifyArenaKey(provider, val);
      setKeyStatus((prev) => ({
        ...prev,
        [provider]: { valid: res.valid, detail: res.detail },
      }));
      if (provider === "gemini") {
        setGeminiDiscovery({
          loading: false,
          configured: true,
          key_source: "session_input",
          valid: res.valid,
          detail: res.detail,
          excluded_count: res.excluded_count ?? 0,
        });
        applyDiscoveredGeminiModels(res.models || [], res.valid);
      }
    } catch (err) {
      setKeyStatus((prev) => ({
        ...prev,
        [provider]: {
          valid: false,
          detail: err instanceof Error ? err.message : "Failed to verify key",
        },
      }));
    }
  };

  const activeModels =
    benchmarkMode === "cost_saving" ? [selectedGeminiModel] : expressModels;
  const effectiveImagesPerCall =
    benchmarkMode === "cost_saving" ? 5 : imagesPerCall;
  const effectiveNumStrips =
    benchmarkMode === "cost_saving"
      ? Math.min(Math.max(1, numStrips), 15)
      : numStrips;
  const estCallsPerModel = Math.ceil(effectiveNumStrips / effectiveImagesPerCall);

  const switchBenchmarkMode = (nextMode: "cost_saving" | "express") => {
    setBenchmarkMode(nextMode);
    if (nextMode === "cost_saving") {
      setShowKeyDrawer(false);
      setImagesPerCall(5);
      setNumStrips((prev) => (prev > 15 ? 15 : prev));
      void loadGeminiModels(undefined, true);
    } else {
      const sessionGem = (apiKeys.gemini || "").trim();
      void loadGeminiModels(sessionGem || undefined, true);
    }
  };

  const toggleModel = (id: string) => {
    if (benchmarkMode === "cost_saving") return;
    setExpressModels((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((m) => m !== id)
          : prev
        : prev.length >= 4
        ? prev
        : [...prev, id]
    );
  };

  const toggleTaskCategory = (catId: string) => {
    setSelectedTasks((prev) =>
      prev.includes(catId)
        ? prev.length > 1
          ? prev.filter((c) => c !== catId)
          : prev
        : [...prev, catId]
    );
  };

  const handleLaunch = async () => {
    setRunning(true);
    setErrorMsg(null);
    setReportFilter("all");
    try {
      const cleanedKeys =
        benchmarkMode === "cost_saving"
          ? {}
          : Object.fromEntries(
              Object.entries(apiKeys).filter(([, v]) => v.trim().length > 0)
            );
      const resp = await startArenaRun({
        models: activeModels,
        num_strips: effectiveNumStrips,
        images_per_call: effectiveImagesPerCall,
        benchmark_mode: benchmarkMode,
        physics_mode: physicsMode,
        custom_physics: physicsMode === "custom" ? studioPhysics : undefined,
        task_categories:
          benchmarkMode === "express" ? selectedTasks : undefined,
        api_keys:
          benchmarkMode === "express" && Object.keys(cleanedKeys).length > 0
            ? cleanedKeys
            : undefined,
      });

      stopSync();
      const wsBase = getWsBase();
      const startRestPolling = () => {
        if (pollRef.current) return;
        pollRef.current = setInterval(async () => {
          try {
            const raw = (await getArenaStatus(resp.run_id)) as ArenaStreamState & {
              history?: ArenaStreamState["recent_history"];
              scoreboard?: Record<string, ArenaStreamState["scoreboard"][number]> | ArenaStreamState["scoreboard"];
            };
            const normalized: ArenaStreamState = {
              run_id: raw.run_id,
              status: raw.status,
              benchmark_mode: raw.benchmark_mode,
              started_at_unix: raw.started_at_unix,
              images_tested: raw.images_tested,
              images_passed: raw.images_passed,
              images_per_call: raw.images_per_call,
              api_calls_per_model: raw.api_calls_per_model,
              completed_tasks: raw.completed_tasks,
              total_tasks: raw.total_tasks,
              scoreboard: Array.isArray(raw.scoreboard)
                ? raw.scoreboard
                : Object.values(raw.scoreboard || {}),
              current_event: raw.current_event,
              recent_history: raw.recent_history || (raw.history ? raw.history.slice(-12) : []),
              scans_summary: raw.scans_summary,
              report_url: raw.report_url,
              report_pdf_url: raw.report_pdf_url,
            };
            setStream(normalized);
            if (normalized.status === "completed" || normalized.status === "failed") {
              stopSync();
              setRunning(false);
              onRunCompleted?.();
            }
          } catch {
            // Keep polling silently on transient network hiccup
          }
        }, 1200);
      };

      if (wsBase) {
        const ws = new WebSocket(`${wsBase}/ws/arena/${resp.run_id}`);
        wsRef.current = ws;
        let finished = false;
        ws.onmessage = (evt) => {
          const data = JSON.parse(evt.data) as ArenaStreamState;
          setStream(data);
          if (data.status === "completed" || data.status === "failed") {
            finished = true;
            setRunning(false);
            onRunCompleted?.();
            stopSync();
          }
        };
        ws.onerror = () => {
          if (!finished) startRestPolling();
        };
        ws.onclose = () => {
          if (!finished) startRestPolling();
        };
      } else {
        startRestPolling();
      }
    } catch (err) {
      setRunning(false);
      setErrorMsg(err instanceof Error ? err.message : "Failed to launch Arena");
    }
  };

  const cur = stream?.current_event ?? null;

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 py-5">
      {/* Control & Model Selection Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
        {/* Mode Switcher Section with Animated Rotating Red Borderline */}
        <div className="arena-red-border-wrap mb-4">
          <span aria-hidden="true" className="arena-red-border-spinner" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 rounded-[10px] bg-[#070d19]/95 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={running}
                onClick={() => switchBenchmarkMode("cost_saving")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  benchmarkMode === "cost_saving"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/50 shadow-sm"
                    : "text-slate-400 border border-transparent hover:text-slate-200"
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Cost Saving Mode (Free Tier)
              </button>

              {/* Center Interactive Mode Toggle Switch Button */}
              <button
                type="button"
                role="switch"
                aria-checked={benchmarkMode === "express"}
                aria-label="Toggle between Cost Saving Mode and Express Mode"
                disabled={running}
                onClick={() =>
                  switchBenchmarkMode(
                    benchmarkMode === "cost_saving" ? "express" : "cost_saving"
                  )
                }
                className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full border p-0.5 transition-colors cursor-pointer ${
                  benchmarkMode === "cost_saving"
                    ? "border-rose-500/70 bg-rose-950/70"
                    : "border-cyan-400/70 bg-cyan-950/70"
                } disabled:opacity-50`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full shadow-md transition-transform duration-200 ${
                    benchmarkMode === "cost_saving"
                      ? "translate-x-0.5 bg-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.8)]"
                      : "translate-x-7 bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                  }`}
                />
              </button>

              <button
                type="button"
                disabled={running}
                onClick={() => switchBenchmarkMode("express")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  benchmarkMode === "express"
                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm"
                    : "text-slate-400 border border-transparent hover:text-slate-200"
                }`}
              >
                <Zap className="h-3.5 w-3.5" />
                Express Mode (BYOK + Custom Tests)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-300">
              <span className="rounded border border-rose-500/35 bg-rose-950/40 px-2.5 py-1 text-rose-200">
                1 Tool Call / {effectiveImagesPerCall} Img{effectiveImagesPerCall > 1 ? "s" : ""} = Batch JSON
              </span>
              <span className="rounded border border-emerald-500/35 bg-emerald-950/40 px-2.5 py-1 text-emerald-300">
                {benchmarkMode === "cost_saving"
                  ? `Quota Safe: ${estCallsPerModel}/3 Gemini calls → ${effectiveNumStrips} images (14 RPM cap)`
                  : `Calls: ${estCallsPerModel} / model → ${effectiveNumStrips} images`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Adversarial VLM Benchmark Arena (Live Split-Screen Evaluation)
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              {benchmarkMode === "cost_saving"
                ? "Single Gemini model · Attaches up to 5 images per call × 3 calls max = 15 images scanned + JSON report · API keys locked."
                : "Paste your own API keys, compare 1–4 models, attach 1 or 5 images per tool call, and export JSON/CSV reports."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={physicsMode}
              onChange={(e) =>
                setPhysicsMode(e.target.value as "degradation_sweep" | "custom")
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
            >
              <option value="degradation_sweep">
                Physics Sweep (0.10 → 0.95 Glare/Crinkle)
              </option>
              <option value="custom">Use Studio Physics Settings</option>
            </select>

            {benchmarkMode === "cost_saving" ? (
              <select
                value={effectiveNumStrips}
                onChange={(e) => setNumStrips(Math.min(15, Number(e.target.value)))}
                className="rounded-lg border border-emerald-500/40 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-200"
              >
                <option value={3}>3 images (1 call · minimal)</option>
                <option value={5}>5 images (1 call · 5×1 batch)</option>
                <option value={10}>10 images (2 calls · 5×2 batches)</option>
                <option value={15}>15 images (3 calls · 5×3 Free-Tier Max)</option>
              </select>
            ) : (
              <>
                <select
                  value={imagesPerCall}
                  onChange={(e) => setImagesPerCall(Number(e.target.value))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-cyan-200"
                >
                  <option value={5}>5 imgs / tool call</option>
                  <option value={1}>1 img / tool call</option>
                </select>
                <select
                  value={numStrips}
                  onChange={(e) => setNumStrips(Number(e.target.value))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200"
                >
                  <option value={3}>3 images ({Math.ceil(3 / imagesPerCall)} call/model)</option>
                  <option value={5}>5 images ({Math.ceil(5 / imagesPerCall)} calls/model)</option>
                  <option value={10}>10 images ({Math.ceil(10 / imagesPerCall)} calls/model)</option>
                  <option value={15}>15 images ({Math.ceil(15 / imagesPerCall)} calls/model)</option>
                  <option value={20}>20 images ({Math.ceil(20 / imagesPerCall)} calls/model)</option>
                </select>
              </>
            )}

            <button
              type="button"
              disabled={benchmarkMode === "cost_saving"}
              title={
                benchmarkMode === "cost_saving"
                  ? "API keys input disabled in Cost Saving Mode"
                  : "Configure BYOK API keys"
              }
              onClick={() => setShowKeyDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition ${
                benchmarkMode === "cost_saving"
                  ? "cursor-not-allowed border-slate-800 bg-slate-950/40 text-slate-500 opacity-65"
                  : "cursor-pointer border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/40"
              }`}
            >
              {benchmarkMode === "cost_saving" ? (
                <Lock className="h-3.5 w-3.5 text-slate-500" />
              ) : (
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              )}
              {benchmarkMode === "cost_saving" ? "Keys Locked" : "API Keys"}
              {benchmarkMode === "express" &&
                Object.values(apiKeys).filter((v) => v.trim().length > 0).length > 0 && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    {Object.values(apiKeys).filter((v) => v.trim().length > 0).length} Live
                  </span>
                )}
            </button>

            <button
              type="button"
              disabled={running}
              onClick={handleLaunch}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-400 to-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {running ? "Evaluating Live..." : "Run Live Benchmark"}
            </button>

            {stream && stream.status === "completed" && (
              <>
                <a
                  href={getArenaPdfReportUrl(stream.run_id)}
                  download={`phagusynth_${stream.run_id}_report.pdf`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Download PDF Report
                </a>
                <a
                  href={getArenaReportUrl(stream.run_id)}
                  download={`phagusynth_${stream.run_id}_report.json`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save Report .JSON
                </a>
                <a
                  href={getAnalyticsExportUrl("csv", stream.run_id)}
                  download={`phagusynth_${stream.run_id}.csv`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .CSV
                </a>
              </>
            )}
          </div>
        </div>

        {/* Model Selector Pills */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {(availableModels.length > 0
            ? availableModels
            : [
                {
                  id: "gemini-3.5-flash-lite",
                  name: "Gemini 3.5 Flash-Lite",
                  provider: "gemini",
                  description: "Google free-tier multimodal model",
                  live_api_configured: false,
                },
                {
                  id: "gpt-4o",
                  name: "GPT-4o Vision",
                  provider: "openai",
                  description: "OpenAI frontier VLM",
                  live_api_configured: false,
                },
                {
                  id: "claude-3-7-sonnet",
                  name: "Claude 3.7 Sonnet",
                  provider: "anthropic",
                  description: "Anthropic multimodal model",
                  live_api_configured: false,
                },
                {
                  id: "qwen2.5-vl-72b",
                  name: "Qwen 2.5 VL 72B",
                  provider: "qwen",
                  description: "DashScope / Qwen-VL flagship",
                  live_api_configured: false,
                },
              ]
          ).map((m) => {
            const isGeminiCard = m.provider === "gemini";
            const matchedGemini = isGeminiCard
              ? geminiModels.find((g) => g.id === selectedGeminiModel)
              : undefined;
            const effectiveId = isGeminiCard ? selectedGeminiModel : m.id;
            const cardName = isGeminiCard && matchedGemini ? matchedGemini.name : m.name;
            const cardDesc = isGeminiCard
              ? matchedGemini
                ? `Selected Image+Text model (${selectedGeminiModel})`
                : m.description
              : m.description;
            const active = activeModels.includes(effectiveId);
            const lockedOut = benchmarkMode === "cost_saving" && !isGeminiCard;
            const hasKey = isGeminiCard
              ? benchmarkMode === "cost_saving"
                ? m.live_api_configured || (geminiDiscovery.key_source === "server_env" && Boolean(geminiDiscovery.valid))
                : m.live_api_configured || Boolean(geminiDiscovery.valid) || (apiKeys.gemini?.trim().length ?? 0) > 0
              : benchmarkMode === "cost_saving"
              ? false
              : m.live_api_configured || (apiKeys[m.provider]?.trim().length ?? 0) > 0;
            return (
              <div
                key={m.id}
                role={lockedOut ? undefined : "button"}
                tabIndex={lockedOut ? -1 : 0}
                onClick={() => !lockedOut && toggleModel(effectiveId)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (!lockedOut && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    toggleModel(effectiveId);
                  }
                }}
                className={`flex flex-col justify-between gap-2.5 rounded-lg border p-3 text-left transition ${
                  lockedOut
                    ? "cursor-not-allowed border-slate-900 bg-slate-950/35 opacity-40"
                    : active
                    ? "border-cyan-500/60 bg-cyan-500/10 cursor-pointer"
                    : "border-slate-800 bg-slate-950/60 opacity-75 hover:opacity-100 cursor-pointer"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-100">{cardName}</div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {lockedOut
                        ? "Disabled in Cost Saving Mode"
                        : isGeminiCard && geminiDiscovery.valid && geminiModels.length > 0
                        ? `Image+Text only · ${geminiModels.length} ready`
                        : cardDesc}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isGeminiCard && (
                      <button
                        type="button"
                        disabled={geminiDiscovery.loading}
                        title="Refresh available Image+Text Gemini models (API key kept hidden)"
                        onClick={(e) => {
                          e.stopPropagation();
                          void loadGeminiModels(
                            benchmarkMode === "express" ? apiKeys.gemini : undefined,
                            true
                          );
                        }}
                        className="rounded border border-slate-700/80 bg-slate-900/90 p-1 text-slate-300 transition hover:border-cyan-400 hover:text-cyan-200 disabled:opacity-50 cursor-pointer"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${geminiDiscovery.loading ? "animate-spin" : ""}`}
                        />
                      </button>
                    )}
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                        lockedOut
                          ? "bg-slate-900 text-slate-600"
                          : hasKey
                          ? "border border-emerald-500/30 bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {lockedOut ? "LOCKED" : hasKey ? "LIVE API" : "PHYSICS SIM"}
                    </span>
                  </div>
                </div>

                {isGeminiCard ? (
                  <div
                    className="space-y-1 border-t border-slate-800/70 pt-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-1 font-mono text-[10px]">
                      <span className="inline-flex items-center gap-1 text-slate-400">
                        <ShieldCheck className="h-3 w-3 text-emerald-400" />
                        {geminiDiscovery.valid
                          ? geminiDiscovery.key_source === "session_input"
                            ? "Session Key · Hidden"
                            : "Server Key · Hidden"
                          : geminiDiscovery.loading
                          ? "Loading models..."
                          : "Image+Text Model"}
                      </span>
                      {geminiDiscovery.valid && (
                        <span
                          className="text-slate-500"
                          title="Live API, native-audio, TTS, and image-gen models excluded"
                        >
                          No Live API
                        </span>
                      )}
                    </div>
                    <select
                      aria-label="Select available Gemini Vision+Text model"
                      disabled={running || geminiDiscovery.loading}
                      value={selectedGeminiModel}
                      onChange={(e) => selectGeminiModel(e.target.value)}
                      className="w-full cursor-pointer rounded-md border border-cyan-500/35 bg-slate-900/95 px-2 py-1.5 font-mono text-[11px] font-medium text-cyan-200 outline-none transition hover:border-cyan-400/70 focus:border-cyan-400 disabled:opacity-50"
                    >
                      {geminiModels.length > 0 ? (
                        geminiModels.map((g) => (
                          <option key={g.id} value={g.id} className="bg-slate-950 text-slate-100">
                            {g.name} ({g.id})
                          </option>
                        ))
                      ) : (
                        <option value={selectedGeminiModel} className="bg-slate-950 text-slate-100">
                          {cardName} ({selectedGeminiModel})
                        </option>
                      )}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border-t border-slate-800/60 pt-2 font-mono text-[10px] text-slate-500">
                    <span className="uppercase">{m.provider}</span>
                    <span>
                      {lockedOut
                        ? "Express Mode Only"
                        : active
                        ? "Selected for Scan"
                        : "Click to Select"}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Express Mode: Default Task Selection Pills */}
        {benchmarkMode === "express" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
            <span className="font-mono text-[10px] font-bold uppercase text-slate-400">
              Verification Tasks:
            </span>
            {DEFAULT_TEST_TASKS.map((tc) => {
              const checked = selectedTasks.includes(tc.id);
              return (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => toggleTaskCategory(tc.id)}
                  className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    checked
                      ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                      : "border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300"
                  }`}
                >
                  {checked ? "✓ " : ""}{tc.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Optional Live API Key Configuration (Only unlocked in Express Mode) */}
        {benchmarkMode === "express" && showKeyDrawer && (
          <div className="mt-4 space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/90 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                Paste live provider keys (Gemini, OpenAI, Anthropic, Qwen/DashScope) or OpenRouter (<code className="text-sky-300">sk-or-...</code>) keys.
              </span>
              <span className="text-[10px] text-slate-500">
                Stored only in this browser tab session.
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { provider: "gemini", label: "Gemini API Key (AIza...)" },
                { provider: "openai", label: "OpenAI API Key (sk-...)" },
                { provider: "anthropic", label: "Anthropic Key (sk-ant-...)" },
                { provider: "qwen", label: "Qwen / DashScope Key" },
              ].map((item) => {
                const st = keyStatus[item.provider];
                return (
                  <div key={item.provider} className="space-y-1 text-[11px]">
                    <span className="block font-mono text-slate-400">{item.label}</span>
                    <div className="flex gap-1.5">
                      <input
                        type="password"
                        placeholder="Optional (physics sim if blank)"
                        value={apiKeys[item.provider] || ""}
                        onChange={(e) => updateProviderKey(item.provider, e.target.value)}
                        className="min-w-0 flex-1 rounded border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        disabled={Boolean(st?.checking)}
                        onClick={() => handleVerifyKey(item.provider)}
                        className="shrink-0 rounded border border-slate-700 bg-slate-800 px-2 py-1 font-mono text-[10px] font-semibold text-slate-200 hover:border-cyan-400 disabled:opacity-50 cursor-pointer"
                      >
                        {st?.checking ? "..." : "Test"}
                      </button>
                    </div>
                    {st?.detail && (
                      <div
                        className={`font-mono text-[10px] leading-snug ${
                          st.valid ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {st.detail}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Live Scoreboard Strip */}
      {stream && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 font-mono">
            <div className="text-[10px] uppercase text-slate-400">Progress</div>
            <div className="mt-1 text-lg font-bold text-cyan-300">
              {stream.completed_tasks} / {stream.total_tasks}
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{
                  width: `${
                    stream.total_tasks > 0
                      ? (stream.completed_tasks / stream.total_tasks) * 100
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          {stream.scoreboard.map((sb) => (
            <div
              key={sb.model_id}
              className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  {sb.model_name}
                </span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                  {sb.mode === "live_api" ? "LIVE" : "SIM"}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between font-mono">
                <span
                  className={`text-xl font-bold ${
                    sb.accuracy_pct >= 75
                      ? "text-emerald-400"
                      : sb.accuracy_pct >= 50
                      ? "text-amber-300"
                      : "text-rose-400"
                  }`}
                >
                  {sb.accuracy_pct.toFixed(1)}%
                </span>
                <span className="text-xs text-slate-400">
                  {sb.passed}/{sb.total} passed
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LIVE SPLIT-SCREEN STREAM: Test Image (Left) | Ground Truth (Center) | Side-by-Side Predictions (Right) */}
      {cur ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Current Degraded Test Image */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-5">
            <div className="mb-2 flex items-center justify-between font-mono text-xs">
              <span className="font-semibold text-slate-200">
                Test Sample #{cur.step} · {cur.recipe.metadata.brand_name}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-cyan-300">
                {cur.task.degradation_bucket}
              </span>
            </div>

            <XRayOverlayCanvas
              imageB64={cur.image_b64}
              recipe={cur.recipe}
              compact
              highlightBox={cur.task.target_bbox_warped}
            />

            <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[11px] text-slate-300">
              <div className="rounded bg-slate-950/80 px-2.5 py-1.5 border border-slate-800">
                Glare:{" "}
                <span className="text-amber-300 font-bold">
                  {Math.round(cur.recipe.physics.glare_intensity * 100)}%
                </span>
              </div>
              <div className="rounded bg-slate-950/80 px-2.5 py-1.5 border border-slate-800">
                Crinkle:{" "}
                <span className="text-cyan-300 font-bold">
                  {Math.round(cur.recipe.physics.crinkle_depth * 100)}%
                </span>
              </div>
              <div className="rounded bg-slate-950/80 px-2.5 py-1.5 border border-slate-800">
                Tilt:{" "}
                <span className="text-purple-300 font-bold">
                  {cur.recipe.physics.camera_tilt_deg.toFixed(0)}°
                </span>
              </div>
            </div>
          </div>

          {/* Center: Deterministic Ground Truth */}
          <div className="flex flex-col justify-between rounded-xl border border-cyan-500/30 bg-slate-900/70 p-4 lg:col-span-3">
            <div>
              <div className="mb-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase text-cyan-300">
                <ShieldCheck className="h-4 w-4" />
                Deterministic Truth
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="text-[11px] font-semibold text-slate-400">
                  {cur.task.category_label}
                </div>
                <p className="mt-1 text-sm font-medium text-slate-100">
                  {cur.task.question}
                </p>
              </div>

              <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5">
                <div className="font-mono text-[10px] uppercase text-emerald-300">
                  Verified Answer Key
                </div>
                <div className="mt-1 font-mono text-2xl font-bold text-emerald-200 break-all">
                  {cur.task.ground_truth_display}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 border-t border-slate-800 pt-3 font-mono text-[11px] text-slate-400">
              <div>EXP: {cur.recipe.metadata.exp_date} (rot {cur.recipe.traps.exp_rotation_deg}°)</div>
              <div>Batch: {cur.recipe.metadata.batch_number}</div>
              <div>
                Intact: {cur.recipe.slots.filter((s) => s.state === 0).length} /{" "}
                {cur.recipe.slots.length}
              </div>
              <div>
                Dosage Trap: {cur.recipe.metadata.dosage_str} vs{" "}
                {cur.recipe.traps.dosage_confounder_str}
              </div>
            </div>
          </div>

          {/* Right: Single Tool Call Payload + Side-by-Side Model Predictions */}
          <div className="flex flex-col gap-2.5 lg:col-span-4">
            {cur.tool_calls && cur.tool_calls.length > 0 && (
              <div className="rounded-xl border border-cyan-500/30 bg-slate-950/90 p-3">
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5 font-bold uppercase text-cyan-300">
                    <Terminal className="h-3.5 w-3.5" />
                    Tool Call ({cur.images_per_call ?? 1} Img Batch · Call #{cur.api_calls_per_model ?? 1})
                  </span>
                  <span className="text-slate-400">
                    Image #{cur.image_index ?? 1}/{cur.images_tested ?? "?"}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-36 overflow-auto">
                  {cur.tool_calls.map((tc) => (
                    <div
                      key={tc.model_id}
                      className="rounded border border-slate-800 bg-slate-900/90 p-2 font-mono text-[10px]"
                    >
                      <div className="flex items-center justify-between text-slate-300">
                        <span className="font-bold text-cyan-200">
                          {tc.model_name} → {tc.tool_call_name || "submit_forensic_extraction"}()
                        </span>
                        <span className="text-slate-400">{tc.latency_ms}ms</span>
                      </div>
                      <pre className="mt-1 whitespace-pre-wrap break-all text-[10px] leading-relaxed text-emerald-300/90">
                        {JSON.stringify(tc.tool_call_args, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="font-mono text-[11px] font-bold uppercase text-slate-400">
              Side-by-Side VLM Responses
            </div>
            {cur.predictions.map((p) => (
              <div
                key={p.model_id}
                className={`rounded-xl border p-3.5 transition ${
                  p.passed
                    ? "border-emerald-500/35 bg-emerald-950/20"
                    : "border-rose-500/40 bg-rose-950/25"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      {p.model_name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {p.latency_ms} ms
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${
                      p.passed
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                    }`}
                  >
                    {p.passed ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <XCircle className="h-3 w-3" />
                    )}
                    {p.passed ? "PASS" : p.failure_category || "FAIL"}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="rounded bg-slate-950/70 px-2.5 py-1.5">
                    <span className="block text-[9px] text-slate-500">RAW OUTPUT</span>
                    <span className="text-slate-200 break-all">{p.raw_response}</span>
                  </div>
                  <div className="rounded bg-slate-950/70 px-2.5 py-1.5">
                    <span className="block text-[9px] text-slate-500">PARSED</span>
                    <span
                      className={
                        p.passed ? "text-emerald-300 font-semibold" : "text-rose-300 font-semibold"
                      }
                    >
                      {p.normalized_prediction}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 font-mono text-[10px] text-slate-400">
                  {p.reason}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-900/30 text-center">
          <Swords className="h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">
            Ready to stress-test frontier VLMs on uncontaminated GPU-synthesized strips
          </p>
          <p className="text-xs text-slate-500">
            Click &ldquo;Run Live Benchmark&rdquo; above to stream side-by-side predictions over WebSockets.
          </p>
        </div>
      )}

      {/* Per-Image Inspection Diff Report (Actual vs Recognized with Green/Red Highlights) */}
      {stream && stream.scans_summary && stream.scans_summary.length > 0 && (() => {
        const scans: ArenaScanSummary[] = stream.scans_summary;
        const totalImages = stream.images_tested ?? scans.length;
        const passedImages =
          stream.images_passed ?? scans.filter((s) => s.all_passed).length;
        const failedImages = Math.max(0, scans.length - passedImages);
        const primaryBoard = stream.scoreboard?.[0];
        const totalPassedChecks = stream.scoreboard.reduce((a, b) => a + b.passed, 0);
        const totalAllChecks = stream.scoreboard.reduce((a, b) => a + b.total, 0);
        const accuracyPct =
          stream.scoreboard.length === 1 && primaryBoard
            ? primaryBoard.accuracy_pct
            : totalAllChecks > 0
            ? Math.round((totalPassedChecks / totalAllChecks) * 1000) / 10
            : 0;
        const modelNames =
          stream.scoreboard.map((s) => s.model_name).join(", ") || "Gemini 3.5 Flash-Lite";
        const modelIds =
          stream.scoreboard.map((s) => s.model_id).join(", ") || "gemini-3.5-flash-lite";
        const testTimeStr = stream.started_at_unix
          ? new Date(stream.started_at_unix * 1000).toLocaleString()
          : "Just now";
        const visibleScans = scans.filter((s) => {
          if (reportFilter === "failed") return !s.all_passed;
          if (reportFilter === "passed") return s.all_passed;
          return true;
        });

        return (
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
            {/* Top Minimal Report Summary Header */}
            <div className="mb-4 flex flex-col gap-3 border-b border-slate-800 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Per-Image Live Benchmark Report
                </h3>
                <p className="text-xs text-slate-400">
                  Side-by-side Ground Truth vs. Recognized Values —{" "}
                  <span className="font-semibold text-emerald-300">Green = Correct</span>,{" "}
                  <span className="font-semibold text-rose-300">Red = Wrong Value</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950/80 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReportFilter("all")}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      reportFilter === "all"
                        ? "bg-slate-800 text-slate-100"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    All ({scans.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFilter("failed")}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      reportFilter === "failed"
                        ? "bg-rose-500/25 text-rose-200"
                        : "text-slate-400 hover:text-rose-300"
                    }`}
                  >
                    Failed ({failedImages})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportFilter("passed")}
                    className={`rounded-md px-2.5 py-1 font-semibold transition ${
                      reportFilter === "passed"
                        ? "bg-emerald-500/25 text-emerald-200"
                        : "text-slate-400 hover:text-emerald-300"
                    }`}
                  >
                    Passed ({passedImages})
                  </button>
                </div>
                {stream.status === "completed" && (
                  <a
                    href={getArenaPdfReportUrl(stream.run_id)}
                    download={`phagusynth_${stream.run_id}_report.pdf`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Export PDF Report
                  </a>
                )}
              </div>
            </div>

            {/* Minimal Top Details Grid */}
            <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Website Name
                </div>
                <div className="mt-0.5 text-sm font-bold text-cyan-300">PhaguSynth</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Images Passed
                </div>
                <div
                  className={`mt-0.5 font-mono text-sm font-bold ${
                    passedImages === totalImages ? "text-emerald-300" : "text-amber-300"
                  }`}
                >
                  {passedImages} / {totalImages}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Accuracy
                </div>
                <div className="mt-0.5 font-mono text-sm font-bold text-slate-100">
                  {accuracyPct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Model Name
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-slate-200" title={modelNames}>
                  {modelNames}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Model ID
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-300" title={modelIds}>
                  {modelIds}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Test Date &amp; Time
                </div>
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-300">
                  {testTimeStr}
                </div>
              </div>
            </div>

            {/* Per-Image Strip Card + Red/Green Diff Table */}
            <div className="flex flex-col gap-4">
              {visibleScans.map((scan) => (
                <div
                  key={scan.image_index}
                  className={`flex flex-col gap-4 rounded-xl border p-3.5 md:flex-row ${
                    scan.all_passed
                      ? "border-emerald-500/35 bg-emerald-950/10"
                      : "border-rose-500/45 bg-rose-950/15"
                  }`}
                >
                  {/* Left: Actual Strip Image + Image Verdict */}
                  <div className="flex w-full shrink-0 flex-col gap-2 md:w-[270px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-200">
                        Image #{scan.image_index + 1}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          scan.all_passed
                            ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                            : "border-rose-500/45 bg-rose-500/20 text-rose-200"
                        }`}
                      >
                        {scan.all_passed ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {scan.all_passed ? "PASSED" : "FAILED"} ({scan.passed_checks}/
                        {scan.total_checks})
                      </span>
                    </div>

                    <div className="overflow-hidden rounded-lg border border-slate-800 bg-black">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getArenaAssetUrl(scan.image_url)}
                        alt={`Scanned Strip #${scan.image_index + 1}: ${scan.brand_name}`}
                        className="aspect-[3/2] w-full object-cover"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate font-semibold text-slate-200">
                        {scan.brand_name}{" "}
                        <span className="text-slate-400">({scan.dosage_str})</span>
                      </span>
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        {scan.degradation_bucket}
                      </span>
                    </div>
                  </div>

                  {/* Right: Actual vs Recognized Side-by-Side Table */}
                  <div className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/75">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-800 bg-slate-900/90 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-3 py-2">Field / Check</th>
                          <th className="px-3 py-2">Actual Result</th>
                          <th className="px-3 py-2">Recognized Result</th>
                          <th className="px-3 py-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {scan.rows.map((row) => {
                          const rowFailed = row.predictions.some((p) => !p.passed);
                          const showModelLabel = row.predictions.length > 1;
                          return (
                            <tr
                              key={row.category}
                              className={
                                rowFailed
                                  ? "bg-rose-950/35 hover:bg-rose-950/50"
                                  : "bg-emerald-950/20 hover:bg-emerald-950/35"
                              }
                            >
                              <td className="px-3 py-2 font-medium text-slate-200">
                                {row.category}
                              </td>
                              <td className="px-3 py-2 font-mono font-semibold text-slate-100">
                                {row.ground_truth}
                              </td>
                              <td className="px-3 py-2 font-mono">
                                <div className="flex flex-col gap-1">
                                  {row.predictions.map((p) => (
                                    <div key={p.model_id} className="flex flex-wrap items-center gap-1.5">
                                      {showModelLabel && (
                                        <span className="text-[10px] text-slate-400">
                                          {p.model_name}:
                                        </span>
                                      )}
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-semibold ${
                                          p.passed
                                            ? "bg-emerald-500/15 text-emerald-300"
                                            : "border border-rose-500/45 bg-rose-500/20 text-rose-200"
                                        }`}
                                      >
                                        {p.recognized || "(empty)"}
                                      </span>
                                      {!p.passed && p.reason && (
                                        <span
                                          className="max-w-[260px] truncate text-[10px] text-rose-300/90"
                                          title={p.reason}
                                        >
                                          ({p.reason})
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-right">
                                <div className="inline-flex flex-col items-end gap-1">
                                  {row.predictions.map((p) => (
                                    <span
                                      key={p.model_id}
                                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px] font-bold ${
                                        p.passed
                                          ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                                          : "border-rose-500/50 bg-rose-500/25 text-rose-200"
                                      }`}
                                    >
                                      {p.passed ? "PASS" : "WRONG"}
                                    </span>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              {visibleScans.length === 0 && (
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-center text-xs text-slate-400">
                  No images match the current filter ({reportFilter}).
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Recent Evaluation History Feed */}
      {stream && stream.recent_history.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
            Live Evaluation Stream Log
          </h3>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">#</th>
                  <th className="py-2 pr-3">Task</th>
                  <th className="py-2 pr-3">Bucket</th>
                  <th className="py-2 pr-3">Truth</th>
                  <th className="py-2">Model Results</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {[...stream.recent_history].reverse().map((h) => (
                  <tr key={h.task_id} className="hover:bg-slate-800/30">
                    <td className="py-2 pr-3 text-slate-400">{h.step}</td>
                    <td className="py-2 pr-3 text-slate-200">{h.category_label}</td>
                    <td className="py-2 pr-3 text-cyan-300">{h.degradation_bucket}</td>
                    <td className="py-2 pr-3 font-semibold text-emerald-300">
                      {h.ground_truth}
                    </td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {h.predictions.map((p) => (
                          <span
                            key={p.model_id}
                            className={`rounded px-2 py-0.5 text-[10px] ${
                              p.passed
                                ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {p.model_name}: {p.passed ? "PASS" : p.normalized_prediction}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  KeyRound,
  Play,
  ShieldCheck,
  Swords,
  XCircle,
} from "lucide-react";
import {
  getAnalyticsExportUrl,
  getArenaStatus,
  getWsBase,
  startArenaRun,
  verifyArenaKey,
} from "@/lib/api";
import type { ArenaStreamState, PhysicsParams, VLMModelInfo } from "@/lib/types";
import { XRayOverlayCanvas } from "./XRayOverlayCanvas";

interface BenchmarkArenaProps {
  availableModels: VLMModelInfo[];
  studioPhysics?: PhysicsParams;
  onRunCompleted?: () => void;
}

export function BenchmarkArena({
  availableModels,
  studioPhysics,
  onRunCompleted,
}: BenchmarkArenaProps) {
  const [selectedModels, setSelectedModels] = useState<string[]>([
    "gemini-2.5-flash",
    "gpt-4o",
    "claude-3-7-sonnet",
    "qwen2.5-vl-72b",
  ]);
  const [numStrips, setNumStrips] = useState<number>(6);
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
  const [keyStatus, setKeyStatus] = useState<
    Record<string, { checking?: boolean; valid?: boolean; detail?: string }>
  >({});

  const [running, setRunning] = useState<boolean>(false);
  const [stream, setStream] = useState<ArenaStreamState | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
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

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem("phagusynth_arena_keys");
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, string>;
          const id = window.requestAnimationFrame(() =>
            setApiKeys((prev) => ({ ...prev, ...parsed }))
          );
          return () => {
            window.cancelAnimationFrame(id);
            stopSync();
          };
        }
      } catch {
        // ignore storage parse failure
      }
    }
    return () => {
      stopSync();
    };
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

  const toggleModel = (id: string) => {
    setSelectedModels((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((m) => m !== id) : prev;
      }
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const handleLaunch = async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const cleanedKeys = Object.fromEntries(
        Object.entries(apiKeys).filter(([, v]) => v.trim().length > 0)
      );
      const resp = await startArenaRun({
        models: selectedModels,
        num_strips: numStrips,
        physics_mode: physicsMode,
        custom_physics: physicsMode === "custom" ? studioPhysics : undefined,
        api_keys: Object.keys(cleanedKeys).length > 0 ? cleanedKeys : undefined,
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
              completed_tasks: raw.completed_tasks,
              total_tasks: raw.total_tasks,
              scoreboard: Array.isArray(raw.scoreboard)
                ? raw.scoreboard
                : Object.values(raw.scoreboard || {}),
              current_event: raw.current_event,
              recent_history: raw.recent_history || (raw.history ? raw.history.slice(-12) : []),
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-bold text-slate-100">
                Adversarial VLM Benchmark Arena (Live Split-Screen Evaluation)
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Select 1–4 frontier multimodal models to stress-test against newly synthesized, uncontaminated strips.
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

            <select
              value={numStrips}
              onChange={(e) => setNumStrips(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-200"
            >
              <option value={4}>4 strips (16 tasks)</option>
              <option value={6}>6 strips (24 tasks)</option>
              <option value={10}>10 strips (40 tasks)</option>
              <option value={16}>16 strips (64 tasks)</option>
            </select>

            <button
              type="button"
              onClick={() => setShowKeyDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-300 hover:border-cyan-500/40"
            >
              <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              API Keys
              {Object.values(apiKeys).filter((v) => v.trim().length > 0).length > 0 && (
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
              <a
                href={getAnalyticsExportUrl("csv", stream.run_id)}
                download={`phagusynth_${stream.run_id}.csv`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                Export Run .CSV
              </a>
            )}
          </div>
        </div>

        {/* Model Selector Pills */}
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {(availableModels.length > 0
            ? availableModels
            : [
                {
                  id: "gemini-2.5-flash",
                  name: "Gemini 2.5 Flash",
                  provider: "gemini",
                  description: "Google frontier multimodal model",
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
            const active = selectedModels.includes(m.id);
            const hasKey =
              m.live_api_configured || (apiKeys[m.provider]?.trim().length ?? 0) > 0;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleModel(m.id)}
                className={`flex items-start justify-between rounded-lg border p-3 text-left transition ${
                  active
                    ? "border-cyan-500/60 bg-cyan-500/10"
                    : "border-slate-800 bg-slate-950/60 opacity-65 hover:opacity-100"
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-100">{m.name}</div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{m.description}</div>
                </div>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    hasKey
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {hasKey ? "LIVE API" : "PHYSICS SIM"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional Live API Key Configuration */}
        {showKeyDrawer && (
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

          {/* Right: Side-by-Side Model Predictions */}
          <div className="flex flex-col gap-2.5 lg:col-span-4">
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

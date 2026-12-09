"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Code2,
  Cpu,
  Download,
  FileJson,
  Loader2,
  Pill,
  Play,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Zap,
} from "lucide-react";
import {
  assetUrl,
  downloadSinglePreviewZip,
  generatePreview,
  getApiBase,
  getBatchStatus,
  getBatchTasksJsonlUrl,
  getBatchZipUrl,
  getWsBase,
  listBatches,
  startBatchJob,
} from "@/lib/api";
import type {
  BatchJobState,
  CustomSectionSpec,
  PhysicsParams,
  PreviewResponse,
  SavedBatchRecord,
} from "@/lib/types";
import { XRayOverlayCanvas } from "./XRayOverlayCanvas";

const FOIL_THEME_PRESETS: { name: string; hex: string; rgb: [number, number, number] }[] = [
  { name: "Cobalt", hex: "#1757ad", rgb: [0.09, 0.34, 0.68] },
  { name: "Emerald", hex: "#127a5c", rgb: [0.07, 0.48, 0.36] },
  { name: "Crimson", hex: "#b8242e", rgb: [0.72, 0.14, 0.18] },
  { name: "Amber", hex: "#c26614", rgb: [0.76, 0.40, 0.08] },
  { name: "Violet", hex: "#732e9e", rgb: [0.45, 0.18, 0.62] },
  { name: "Teal", hex: "#0f6b9e", rgb: [0.06, 0.42, 0.62] },
];

const DEFAULT_CUSTOM_SECTIONS: CustomSectionSpec[] = [
  { name: "AM DOSE", cols: 3, pill_type: "capsule", state_mode: "mixed" },
  { name: "PM DOSE", cols: 2, pill_type: "scored_oval", state_mode: "mixed" },
];

const DEFAULT_PHYSICS: PhysicsParams = {
  glare_intensity: 0.48,
  crinkle_depth: 0.36,
  fold_count: 1,
  fold_angle_deg: 34,
  camera_tilt_deg: 14,
  popped_ratio: 0.30,
  crushed_ratio: 0.10,
  sensor_noise: 0.12,
  motion_blur: 0.08,
  chromatic_aberration: 0.15,
  enable_lookalike_trap: true,
  enable_orientation_trap: true,
  grid_rows: null,
  grid_cols: null,
  pill_type: null,
};

interface FactoryStudioProps {
  sharedPhysics?: PhysicsParams;
  onPhysicsChange?: (p: PhysicsParams) => void;
}

export function FactoryStudio({ onPhysicsChange }: FactoryStudioProps) {
  const [physics, setPhysics] = useState<PhysicsParams>(DEFAULT_PHYSICS);
  const [seed, setSeed] = useState<number>(4242);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [pendingSync, setPendingSync] = useState<boolean>(false);
  const [renderElapsedMs, setRenderElapsedMs] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showJson, setShowJson] = useState<boolean>(false);

  // Custom medicine & section designer state
  const [useCustomMedicine, setUseCustomMedicine] = useState<boolean>(false);
  const [customBrand, setCustomBrand] = useState<string>("PARACETAMAX");
  const [customGeneric, setCustomGeneric] = useState<string>("Acetaminophen USP");
  const [customDosageMg, setCustomDosageMg] = useState<number>(500);
  const [customThemeIdx, setCustomThemeIdx] = useState<number>(0);
  const [customSections, setCustomSections] = useState<CustomSectionSpec[]>(DEFAULT_CUSTOM_SECTIONS);
  const [customSectionRows, setCustomSectionRows] = useState<number>(2);
  const [customSetFeedback, setCustomSetFeedback] = useState<boolean>(false);

  // Batch generator state
  const [batchCount, setBatchCount] = useState<number>(100);
  const [saveAllImages, setSaveAllImages] = useState<boolean>(true);
  const [batchJob, setBatchJob] = useState<BatchJobState | null>(null);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [savedBatches, setSavedBatches] = useState<SavedBatchRecord[]>([]);
  const [downloadingSingle, setDownloadingSingle] = useState<boolean>(false);
  const batchWsRef = useRef<WebSocket | null>(null);
  const batchPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);

  const stopBatchSync = useCallback(() => {
    batchWsRef.current?.close();
    batchWsRef.current = null;
    if (batchPollRef.current) {
      clearInterval(batchPollRef.current);
      batchPollRef.current = null;
    }
  }, []);

  const refreshSavedBatches = useCallback(async () => {
    try {
      const res = await listBatches();
      setSavedBatches(res.batches || []);
    } catch {
      // ignore if backend starting up
    }
  }, []);

  useEffect(() => {
    let alive = true;
    listBatches()
      .then((res) => {
        if (alive) setSavedBatches(res.batches || []);
      })
      .catch(() => {
        // ignore if backend starting up
      });
    return () => {
      alive = false;
    };
  }, []);

  const runPreview = useCallback(async (phys: PhysicsParams, s: number) => {
    previewAbortRef.current?.abort();
    const ctrl = new AbortController();
    previewAbortRef.current = ctrl;
    setPendingSync(false);
    setRenderElapsedMs(0);
    setLoadingPreview(true);
    setErrorMsg(null);
    try {
      const data = await generatePreview(phys, s, ctrl.signal);
      setPreview(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : "Failed to connect to GPU API");
    } finally {
      if (previewAbortRef.current === ctrl) {
        setLoadingPreview(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!loadingPreview) return;
    const started = Date.now();
    const tick = setInterval(() => {
      setRenderElapsedMs(Date.now() - started);
    }, 100);
    return () => clearInterval(tick);
  }, [loadingPreview]);

  const syncCustomToPhysics = useCallback(
    (
      enabled: boolean,
      brand: string,
      generic: string,
      dosageMg: number,
      themeIdx: number,
      sections: CustomSectionSpec[],
      rows: number
    ) => {
      setPendingSync(true);
      if (!enabled) {
        setPhysics((p) => ({
          ...p,
          custom_brand_name: null,
          custom_generic_name: null,
          custom_dosage_mg: null,
          custom_theme_rgb: null,
          custom_sections: null,
        }));
        return;
      }
      const theme = FOIL_THEME_PRESETS[themeIdx]?.rgb ?? null;
      setPhysics((p) => ({
        ...p,
        custom_brand_name: brand,
        custom_generic_name: generic,
        custom_dosage_mg: Math.max(1, Math.min(5000, Number(dosageMg) || 500)),
        custom_theme_rgb: theme,
        custom_sections: sections,
        grid_rows: rows,
      }));
    },
    []
  );

  const toggleCustomMedicine = (nextEnabled: boolean) => {
    setUseCustomMedicine(nextEnabled);
    syncCustomToPhysics(
      nextEnabled,
      customBrand,
      customGeneric,
      customDosageMg,
      customThemeIdx,
      customSections,
      customSectionRows
    );
  };

  const updateSection = (idx: number, patch: Partial<CustomSectionSpec>) => {
    const next = customSections.map((sec, i) => (i === idx ? { ...sec, ...patch } : sec));
    setCustomSections(next);
    if (useCustomMedicine) {
      syncCustomToPhysics(
        true,
        customBrand,
        customGeneric,
        customDosageMg,
        customThemeIdx,
        next,
        customSectionRows
      );
    }
  };

  const addSection = () => {
    if (customSections.length >= 4) return;
    const letters = ["SECTION A", "SECTION B", "SECTION C", "SECTION D"];
    const next: CustomSectionSpec[] = [
      ...customSections,
      {
        name: letters[customSections.length] || `SEC ${customSections.length + 1}`,
        cols: 2,
        pill_type: "round_tablet",
        state_mode: "mixed",
      },
    ];
    setCustomSections(next);
    if (useCustomMedicine) {
      syncCustomToPhysics(
        true,
        customBrand,
        customGeneric,
        customDosageMg,
        customThemeIdx,
        next,
        customSectionRows
      );
    }
  };

  const removeSection = (idx: number) => {
    if (customSections.length <= 1) return;
    const next = customSections.filter((_, i) => i !== idx);
    setCustomSections(next);
    if (useCustomMedicine) {
      syncCustomToPhysics(
        true,
        customBrand,
        customGeneric,
        customDosageMg,
        customThemeIdx,
        next,
        customSectionRows
      );
    }
  };

  // Debounced live preview as sliders move
  useEffect(() => {
    onPhysicsChange?.(physics);
    const timer = setTimeout(() => {
      void runPreview(physics, seed);
    }, 220);
    return () => clearTimeout(timer);
  }, [physics, seed, runPreview, onPhysicsChange]);

  useEffect(() => {
    return () => {
      stopBatchSync();
      previewAbortRef.current?.abort();
    };
  }, [stopBatchSync]);

  const isUpdatingPreview = pendingSync || loadingPreview;

  const updatePhys = <K extends keyof PhysicsParams>(key: K, value: PhysicsParams[K]) => {
    setPendingSync(true);
    setPhysics((prev) => ({ ...prev, [key]: value }));
  };

  const requestNewSeed = (nextSeed: number) => {
    setPendingSync(true);
    setSeed(nextSeed);
  };

  const handleSetOnTablet = () => {
    setUseCustomMedicine(true);
    const theme = FOIL_THEME_PRESETS[customThemeIdx]?.rgb ?? null;
    const nextPhys: PhysicsParams = {
      ...physics,
      custom_brand_name: customBrand,
      custom_generic_name: customGeneric,
      custom_dosage_mg: Math.max(1, Math.min(5000, Number(customDosageMg) || 500)),
      custom_theme_rgb: theme,
      custom_sections: customSections,
      grid_rows: customSectionRows,
    };
    setPhysics(nextPhys);
    onPhysicsChange?.(nextPhys);
    void runPreview(nextPhys, seed);
    setCustomSetFeedback(true);
    setTimeout(() => setCustomSetFeedback(false), 1800);
  };

  const applyPreset = (name: "clean" | "glare" | "crinkle" | "max") => {
    setPendingSync(true);
    setPhysics((prev) => {
      if (name === "clean") {
        return {
          ...prev,
          glare_intensity: 0.12,
          crinkle_depth: 0.10,
          fold_count: 0,
          fold_angle_deg: 0,
          camera_tilt_deg: 3,
          sensor_noise: 0.03,
          motion_blur: 0.0,
        };
      }
      if (name === "glare") {
        return {
          ...prev,
          glare_intensity: 0.88,
          crinkle_depth: 0.35,
          fold_count: 1,
          fold_angle_deg: 24,
          camera_tilt_deg: 12,
          sensor_noise: 0.14,
        };
      }
      if (name === "crinkle") {
        return {
          ...prev,
          glare_intensity: 0.55,
          crinkle_depth: 0.85,
          fold_count: 2,
          fold_angle_deg: 38,
          camera_tilt_deg: 20,
          sensor_noise: 0.22,
        };
      }
      return {
        ...prev,
        glare_intensity: 0.92,
        crinkle_depth: 0.88,
        fold_count: 3,
        fold_angle_deg: 46,
        camera_tilt_deg: 34,
        popped_ratio: 0.4,
        crushed_ratio: 0.15,
        sensor_noise: 0.45,
        motion_blur: 0.28,
      };
    });
  };

  const handleStartBatch = async (countOverride?: number) => {
    const count = countOverride ?? batchCount;
    setBatchCount(count);
    setBatchRunning(true);
    setErrorMsg(null);
    try {
      const resp = await startBatchJob(count, physics, 16, saveAllImages);
      setBatchJob({
        batch_id: resp.batch_id,
        status: "running",
        completed: 0,
        total: resp.total,
        progress_pct: 0,
        gpu_throughput_ips: 0,
      });

      stopBatchSync();
      const wsBase = getWsBase();
      const startRestPolling = () => {
        if (batchPollRef.current) return;
        batchPollRef.current = setInterval(async () => {
          try {
            const payload = await getBatchStatus(resp.batch_id);
            setBatchJob(payload);
            if (payload.status === "completed" || payload.status === "failed") {
              stopBatchSync();
              setBatchRunning(false);
              refreshSavedBatches();
            }
          } catch {
            // Transient error during Cloud Run cold request
          }
        }, 1200);
      };

      if (wsBase) {
        const ws = new WebSocket(`${wsBase}/ws/batches/${resp.batch_id}`);
        batchWsRef.current = ws;
        let finished = false;
        ws.onmessage = (evt) => {
          const payload = JSON.parse(evt.data) as BatchJobState;
          setBatchJob(payload);
          if (payload.status === "completed" || payload.status === "failed") {
            finished = true;
            setBatchRunning(false);
            refreshSavedBatches();
            stopBatchSync();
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
      setBatchRunning(false);
      setErrorMsg(err instanceof Error ? err.message : "Batch trigger failed");
    }
  };

  return (
    <div className="mx-auto grid max-w-[1600px] grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-12">
      {/* LEFT PANEL: Custom Medicine + Section Builder + Physics & Batch */}
      <aside className="flex flex-col gap-4 lg:col-span-4">
        {/* Custom Medicine & Section Designer Card */}
        <div className="rounded-xl border border-sky-800/60 bg-slate-900/70 p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Pill className="h-4 w-4 text-orange-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Medicine &amp; Section Builder
              </h2>
            </div>
            <button
              type="button"
              onClick={() => toggleCustomMedicine(!useCustomMedicine)}
              className={`rounded-full px-3 py-1 text-[11px] font-bold transition border cursor-pointer ${
                useCustomMedicine
                  ? "border-orange-400/60 bg-orange-500/20 text-orange-200"
                  : "border-slate-700 bg-slate-950 text-slate-300 hover:border-sky-400/50"
              }`}
            >
              {useCustomMedicine ? "Custom Mode ON" : "Use Custom Medicine"}
            </button>
          </div>

          {!useCustomMedicine ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
              <span>Currently sampling random drugs from Pharma Catalog.</span>
              <button
                type="button"
                onClick={() => toggleCustomMedicine(true)}
                className="shrink-0 font-semibold text-sky-300 hover:text-orange-300 transition cursor-pointer"
              >
                Customize →
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">Medicine Name</span>
                  <input
                    type="text"
                    maxLength={18}
                    value={customBrand}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomBrand(val);
                      syncCustomToPhysics(
                        true,
                        val,
                        customGeneric,
                        customDosageMg,
                        customThemeIdx,
                        customSections,
                        customSectionRows
                      );
                    }}
                    placeholder="e.g. PARACETAMAX"
                    className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs font-semibold uppercase text-slate-100 outline-none focus:border-sky-400"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">Dosage (mg)</span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={customDosageMg}
                    onChange={(e) => {
                      const val = Math.max(1, Number(e.target.value) || 1);
                      setCustomDosageMg(val);
                      syncCustomToPhysics(
                        true,
                        customBrand,
                        customGeneric,
                        val,
                        customThemeIdx,
                        customSections,
                        customSectionRows
                      );
                    }}
                    className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-100 outline-none focus:border-sky-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-12 items-end gap-2">
                <label className="col-span-7 flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">Generic / Formula</span>
                  <input
                    type="text"
                    maxLength={28}
                    value={customGeneric}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomGeneric(val);
                      syncCustomToPhysics(
                        true,
                        customBrand,
                        val,
                        customDosageMg,
                        customThemeIdx,
                        customSections,
                        customSectionRows
                      );
                    }}
                    placeholder="Acetaminophen USP"
                    className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-sky-400"
                  />
                </label>
                <div className="col-span-5 flex flex-col gap-1">
                  <span className="text-[10px] font-medium text-slate-400">Foil Theme</span>
                  <div className="flex items-center justify-between gap-1 rounded-md border border-slate-800 bg-slate-950 px-1.5 py-1">
                    {FOIL_THEME_PRESETS.map((t, idx) => (
                      <button
                        key={t.name}
                        type="button"
                        title={t.name}
                        onClick={() => {
                          setCustomThemeIdx(idx);
                          syncCustomToPhysics(
                            true,
                            customBrand,
                            customGeneric,
                            customDosageMg,
                            idx,
                            customSections,
                            customSectionRows
                          );
                        }}
                        className={`h-4 w-4 rounded-full transition cursor-pointer ${
                          customThemeIdx === idx ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: t.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Section Rows & Presets */}
              <div className="border-t border-slate-800 pt-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">
                    Strip Sections ({customSections.length}/4) • {customSectionRows} Rows
                  </span>
                  <div className="flex items-center gap-1.5">
                    <select
                      value={customSectionRows}
                      onChange={(e) => {
                        const rows = Number(e.target.value);
                        setCustomSectionRows(rows);
                        syncCustomToPhysics(
                          true,
                          customBrand,
                          customGeneric,
                          customDosageMg,
                          customThemeIdx,
                          customSections,
                          rows
                        );
                      }}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-200"
                    >
                      <option value={1}>1 Row</option>
                      <option value={2}>2 Rows</option>
                      <option value={3}>3 Rows</option>
                    </select>
                    <button
                      type="button"
                      disabled={customSections.length >= 4}
                      onClick={addSection}
                      className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Add Section
                    </button>
                  </div>
                </div>

                {/* Quick section presets */}
                <div className="mb-2 grid grid-cols-3 gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      const next: CustomSectionSpec[] = [
                        { name: "AM DOSE", cols: 3, pill_type: "capsule", state_mode: "mixed" },
                        { name: "PM DOSE", cols: 2, pill_type: "scored_oval", state_mode: "mixed" },
                      ];
                      setCustomSections(next);
                      syncCustomToPhysics(true, customBrand, customGeneric, customDosageMg, customThemeIdx, next, customSectionRows);
                    }}
                    className="rounded border border-slate-800 bg-slate-950 px-1.5 py-1 text-slate-300 hover:border-sky-500/50 cursor-pointer"
                  >
                    AM / PM Split
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next: CustomSectionSpec[] = [
                        { name: "ACTIVE", cols: 3, pill_type: "round_tablet", state_mode: "all_intact" },
                        { name: "BOOSTER", cols: 2, pill_type: "capsule", state_mode: "all_intact" },
                        { name: "PLACEBO", cols: 1, pill_type: "round_tablet", state_mode: "all_popped" },
                      ];
                      setCustomSections(next);
                      syncCustomToPhysics(true, customBrand, customGeneric, customDosageMg, customThemeIdx, next, customSectionRows);
                    }}
                    className="rounded border border-slate-800 bg-slate-950 px-1.5 py-1 text-slate-300 hover:border-sky-500/50 cursor-pointer"
                  >
                    3-Zone Pack
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next: CustomSectionSpec[] = [
                        { name: "DAY 1-2", cols: 2, pill_type: "scored_oval", state_mode: "all_popped" },
                        { name: "DAY 3-5", cols: 3, pill_type: "scored_oval", state_mode: "all_intact" },
                      ];
                      setCustomSections(next);
                      syncCustomToPhysics(true, customBrand, customGeneric, customDosageMg, customThemeIdx, next, customSectionRows);
                    }}
                    className="rounded border border-slate-800 bg-slate-950 px-1.5 py-1 text-slate-300 hover:border-sky-500/50 cursor-pointer"
                  >
                    Taper Strip
                  </button>
                </div>

                <div className="space-y-1.5">
                  {customSections.map((sec, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/75 p-1.5"
                    >
                      <input
                        type="text"
                        maxLength={14}
                        value={sec.name}
                        onChange={(e) => updateSection(idx, { name: e.target.value })}
                        placeholder="Section"
                        className="col-span-4 rounded border border-slate-800 bg-slate-900 px-1.5 py-1 font-mono text-[10px] font-semibold uppercase text-slate-100 outline-none focus:border-sky-400"
                      />
                      <select
                        value={sec.cols}
                        onChange={(e) => updateSection(idx, { cols: Number(e.target.value) })}
                        className="col-span-2 rounded border border-slate-800 bg-slate-900 px-1 py-1 font-mono text-[10px] text-slate-200"
                        title="Columns in section"
                      >
                        {[1, 2, 3, 4].map((c) => (
                          <option key={c} value={c}>
                            {c}c
                          </option>
                        ))}
                      </select>
                      <select
                        value={sec.pill_type || "capsule"}
                        onChange={(e) =>
                          updateSection(idx, {
                            pill_type: e.target.value as CustomSectionSpec["pill_type"],
                          })
                        }
                        className="col-span-3 rounded border border-slate-800 bg-slate-900 px-1 py-1 text-[10px] text-slate-200"
                      >
                        <option value="capsule">Capsule</option>
                        <option value="round_tablet">Round</option>
                        <option value="scored_oval">Oval</option>
                      </select>
                      <select
                        value={sec.state_mode}
                        onChange={(e) =>
                          updateSection(idx, {
                            state_mode: e.target.value as CustomSectionSpec["state_mode"],
                          })
                        }
                        className="col-span-2 rounded border border-slate-800 bg-slate-900 px-1 py-1 text-[10px] text-slate-200"
                      >
                        <option value="mixed">Mix</option>
                        <option value="all_intact">Full</option>
                        <option value="all_popped">Empty</option>
                        <option value="all_crushed">Crush</option>
                      </select>
                      <button
                        type="button"
                        disabled={customSections.length <= 1}
                        onClick={() => removeSection(idx)}
                        className="col-span-1 flex justify-center text-slate-500 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                        title="Remove section"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explicit Set / Apply to Strip Button */}
              <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                <button
                  type="button"
                  onClick={handleSetOnTablet}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-md hover:brightness-110 transition cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {customSetFeedback
                    ? "Applied to Tablet Strip!"
                    : loadingPreview
                    ? "Rendering Strip..."
                    : "Set Medicine & Sections on Tablet"}
                </button>
              </div>

              {useCustomMedicine &&
                preview &&
                customBrand.trim().length > 0 &&
                preview.recipe.metadata.brand_name !==
                  customBrand
                    .replace(/[^A-Za-z0-9 \-+/\.()]/g, "")
                    .trim()
                    .toUpperCase()
                    .slice(0, 18) && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                    Active backend returned <code className="font-mono">{preview.recipe.metadata.brand_name}</code> instead of{" "}
                    <code className="font-mono">{customBrand.trim().toUpperCase()}</code>. Restart your backend server (
                    <code className="font-mono">.\start.ps1</code>) to load the updated Python engine.
                  </div>
                )}
            </div>
          )}
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
          {isUpdatingPreview && (
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-slate-800">
              <div className="animate-buffer-bar h-full rounded-full bg-gradient-to-r from-cyan-400 via-white to-sky-400" />
            </div>
          )}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                Physics &amp; Degradation Shader Controls
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {loadingPreview ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Generating {(renderElapsedMs / 1000).toFixed(1)}s
                </span>
              ) : pendingSync ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-ping" />
                  Updating...
                </span>
              ) : preview ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                  Synced · {preview.render_time_ms}ms
                </span>
              ) : null}

              <button
                type="button"
                onClick={() => requestNewSeed(Math.floor(Math.random() * 900000) + 1000)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${loadingPreview ? "animate-spin" : ""}`} />
                New Strip
              </button>
            </div>
          </div>

          {/* Quick Presets */}
          <div className="mb-4 grid grid-cols-4 gap-1.5">
            {[
              { id: "clean", label: "Clean" },
              { id: "glare", label: "Flash Glare" },
              { id: "crinkle", label: "Crumpled" },
              { id: "max", label: "Max Stress" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id as "clean" | "glare" | "crinkle" | "max")}
                className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Sliders */}
          <div className="space-y-3.5 text-xs">
            <SliderRow
              label="Foil Glare Intensity"
              valueDisplay={`${Math.round(physics.glare_intensity * 100)}%`}
              value={physics.glare_intensity}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => updatePhys("glare_intensity", v)}
            />
            <SliderRow
              label="Crinkle Depth H(x,y)"
              valueDisplay={`${Math.round(physics.crinkle_depth * 100)}%`}
              value={physics.crinkle_depth}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => updatePhys("crinkle_depth", v)}
            />
            <SliderRow
              label="3D Fold Hinges"
              valueDisplay={`${physics.fold_count} fold${physics.fold_count === 1 ? "" : "s"}`}
              value={physics.fold_count}
              min={0}
              max={4}
              step={1}
              onChange={(v) => updatePhys("fold_count", Math.round(v))}
            />
            <SliderRow
              label="Fold Intensity Angle"
              valueDisplay={`${physics.fold_angle_deg.toFixed(0)}°`}
              value={physics.fold_angle_deg}
              min={0}
              max={55}
              step={1}
              onChange={(v) => updatePhys("fold_angle_deg", v)}
            />
            <SliderRow
              label="Camera Tilt Angle"
              valueDisplay={`${physics.camera_tilt_deg.toFixed(0)}°`}
              value={physics.camera_tilt_deg}
              min={0}
              max={42}
              step={1}
              onChange={(v) => updatePhys("camera_tilt_deg", v)}
            />
            <SliderRow
              label="Popped Pill Ratio"
              valueDisplay={`${Math.round(physics.popped_ratio * 100)}%`}
              value={physics.popped_ratio}
              min={0}
              max={0.85}
              step={0.05}
              onChange={(v) => updatePhys("popped_ratio", v)}
            />
            <SliderRow
              label="Half-Crushed Ratio"
              valueDisplay={`${Math.round(physics.crushed_ratio * 100)}%`}
              value={physics.crushed_ratio}
              min={0}
              max={0.45}
              step={0.05}
              onChange={(v) => updatePhys("crushed_ratio", v)}
            />
            <SliderRow
              label="Poisson-Gaussian Sensor Noise"
              valueDisplay={`${Math.round(physics.sensor_noise * 100)}%`}
              value={physics.sensor_noise}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => updatePhys("sensor_noise", v)}
            />
            <SliderRow
              label="Motion Blur & Optics"
              valueDisplay={`${Math.round(physics.motion_blur * 100)}%`}
              value={physics.motion_blur}
              min={0}
              max={0.8}
              step={0.02}
              onChange={(v) => updatePhys("motion_blur", v)}
            />
          </div>

          {/* Geometry & Adversarial Trap Toggles */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-800 pt-3.5 text-xs">
            <label className="flex flex-col gap-1 text-slate-400">
              <span className="text-[11px]">Pill Morphology</span>
              <select
                value={physics.pill_type || ""}
                onChange={(e) =>
                  updatePhys(
                    "pill_type",
                    (e.target.value || null) as PhysicsParams["pill_type"]
                  )
                }
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="">Auto (Catalog)</option>
                <option value="capsule">Two-Tone Capsule</option>
                <option value="round_tablet">Round Tablet</option>
                <option value="scored_oval">Scored Oval</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-slate-400">
              <span className="text-[11px]">Grid Matrix</span>
              <select
                value={
                  physics.grid_rows && physics.grid_cols
                    ? `${physics.grid_rows}x${physics.grid_cols}`
                    : ""
                }
                onChange={(e) => {
                  const val = e.target.value;
                  setPendingSync(true);
                  if (!val) {
                    setPhysics((p) => ({ ...p, grid_rows: null, grid_cols: null }));
                  } else {
                    const [r, c] = val.split("x").map(Number);
                    setPhysics((p) => ({ ...p, grid_rows: r, grid_cols: c }));
                  }
                }}
                className="rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="">Auto (2x4 .. 3x4)</option>
                <option value="2x5">2 x 5 (10 slots)</option>
                <option value="3x4">3 x 4 (12 slots)</option>
                <option value="2x4">2 x 4 (8 slots)</option>
                <option value="2x6">2 x 6 (12 slots)</option>
              </select>
            </label>
          </div>

          <div className="mt-3 flex flex-col gap-2 text-xs">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="flex items-center gap-2 text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-purple-400" />
                Lookalike Seam Trap (0/O, 5/S, 1/7)
              </span>
              <input
                type="checkbox"
                checked={physics.enable_lookalike_trap}
                onChange={(e) => updatePhys("enable_lookalike_trap", e.target.checked)}
                className="accent-cyan-400 h-4 w-4"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2">
              <span className="flex items-center gap-2 text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Orientation Trap (Rotate EXP 90°/180°)
              </span>
              <input
                type="checkbox"
                checked={physics.enable_orientation_trap}
                onChange={(e) => updatePhys("enable_orientation_trap", e.target.checked)}
                className="accent-cyan-400 h-4 w-4"
              />
            </label>
          </div>
        </div>

        {/* GPU Batch Generator Trigger */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-lg">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-slate-100">
                {useCustomMedicine
                  ? `Create Dataset: ${(customBrand || "CUSTOM").toUpperCase()}`
                  : "GPU Batch Synthesis Factory"}
              </h2>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">
              {useCustomMedicine ? `${customSections.length} Sections` : "CUDA Tensor Pipeline"}
            </span>
          </div>

          <div className="mb-3 grid grid-cols-3 gap-2">
            {[100, 1000, 5000].map((n) => (
              <button
                key={n}
                type="button"
                disabled={batchRunning}
                onClick={() => handleStartBatch(n)}
                className={`rounded-lg border px-2 py-2 font-mono text-xs font-semibold transition ${
                  batchCount === n
                    ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-700 bg-slate-950 text-slate-300 hover:border-cyan-500/40"
                } disabled:opacity-50`}
              >
                {n.toLocaleString()} imgs
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={10000}
              value={batchCount}
              onChange={(e) => setBatchCount(Math.max(1, Number(e.target.value)))}
              className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100"
            />
            <button
              type="button"
              disabled={batchRunning}
              onClick={() => handleStartBatch()}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg hover:brightness-110 disabled:opacity-60 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {batchRunning
                ? "Creating Dataset..."
                : useCustomMedicine
                ? `Create ${batchCount.toLocaleString()}-Strip Dataset`
                : "Trigger GPU Batch"}
            </button>
          </div>

          <label className="mt-2.5 flex cursor-pointer items-center justify-between text-[11px] text-slate-400">
            <span>Export all images + JSONL for ZIP download (up to 2k imgs)</span>
            <input
              type="checkbox"
              checked={saveAllImages}
              onChange={(e) => setSaveAllImages(e.target.checked)}
              className="accent-cyan-400 h-3.5 w-3.5"
            />
          </label>

          {batchJob && (
            <div className="mt-4 space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/80 p-3">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-slate-300">
                  {batchJob.completed.toLocaleString()} / {batchJob.total.toLocaleString()} strips
                </span>
                <span className="flex items-center gap-1 font-bold text-amber-300">
                  <Zap className="h-3.5 w-3.5" />
                  {batchJob.gpu_throughput_ips.toFixed(1)} img/s
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-200"
                  style={{ width: `${batchJob.progress_pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>ID: {batchJob.batch_id}</span>
                <span>
                  {batchJob.status === "completed" ? (
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      Completed in {batchJob.gpu_elapsed_sec}s GPU
                    </span>
                  ) : (
                    `${batchJob.progress_pct}%`
                  )}
                </span>
              </div>

              {batchJob.status === "completed" && (
                <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-800/80">
                  <a
                    href={getBatchZipUrl(batchJob.batch_id)}
                    download={`phagusynth_${batchJob.batch_id}.zip`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500/20 px-2.5 py-2 font-mono text-[11px] font-bold text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 transition"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Dataset .ZIP ({batchJob.saved_images ?? batchJob.completed})
                  </a>
                  <a
                    href={getBatchTasksJsonlUrl(batchJob.batch_id)}
                    download={`phagusynth_${batchJob.batch_id}_tasks.jsonl`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-cyan-500/15 px-2.5 py-2 font-mono text-[11px] font-semibold text-cyan-200 border border-cyan-500/35 hover:bg-cyan-500/25 transition"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    Tasks .JSONL ({batchJob.total_tasks ?? batchJob.total * 4})
                  </a>
                </div>
              )}
            </div>
          )}

          {savedBatches.length > 0 && (
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-400">
                <span>Saved Batch Datasets</span>
                <button
                  type="button"
                  onClick={refreshSavedBatches}
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Refresh
                </button>
              </div>
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {savedBatches.slice(0, 6).map((b) => (
                  <div
                    key={b.batch_id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 font-mono text-[10px]"
                  >
                    <div>
                      <div className="font-semibold text-slate-200">{b.batch_id}</div>
                      <div className="text-slate-400">
                        {b.count} strips · {b.throughput_ips.toFixed(0)} img/s
                      </div>
                    </div>
                    {b.dataset_ready && (
                      <div className="flex items-center gap-1">
                        <a
                          href={getBatchZipUrl(b.batch_id)}
                          download={`phagusynth_${b.batch_id}.zip`}
                          className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-1 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                        >
                          <Download className="h-3 w-3" />
                          ZIP
                        </a>
                        <a
                          href={getBatchTasksJsonlUrl(b.batch_id)}
                          download={`phagusynth_${b.batch_id}_tasks.jsonl`}
                          className="rounded bg-slate-800 px-2 py-1 text-slate-300 hover:text-cyan-300"
                        >
                          JSONL
                        </a>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL: Live Interactive Preview, X-Ray Inspector & Compiled Ground Truth */}
      <section className="flex flex-col gap-4 lg:col-span-8">
        {errorMsg && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
            Backend error ({getApiBase() || "API unset"}): {errorMsg}.
          </div>
        )}

        {preview ? (
          <>
            <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50 p-4 shadow-xl">
              {isUpdatingPreview && (
                <div className="absolute inset-x-0 top-0 h-1 overflow-hidden bg-slate-800/90">
                  <div className="animate-buffer-bar h-full rounded-full bg-gradient-to-r from-cyan-400 via-white to-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.65)]" />
                </div>
              )}

              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-slate-100">
                      {preview.recipe.metadata.brand_name}{" "}
                      <span className="text-cyan-400">
                        {preview.recipe.metadata.dosage_str}
                      </span>
                    </h2>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {preview.recipe.metadata.generic_name}
                    </span>
                    {isUpdatingPreview && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-200">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {loadingPreview
                          ? `Generating changes (${(renderElapsedMs / 1000).toFixed(1)}s)...`
                          : "Queued shader update..."}
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] text-slate-400">
                    Recipe {preview.recipe.recipe_id} · Seed {preview.recipe.seed} ·{" "}
                    {preview.recipe.topology.rows}x{preview.recipe.topology.cols}{" "}
                    {preview.recipe.topology.pill_type} · Rendered in{" "}
                    <span className="text-emerald-300">{preview.render_time_ms} ms</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`data:image/jpeg;base64,${preview.image_b64}`}
                    download={`${preview.recipe.recipe_id}.jpg`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-cyan-500/40"
                  >
                    <Download className="h-3.5 w-3.5 text-cyan-400" />
                    Image .JPG
                  </a>
                  <button
                    type="button"
                    disabled={downloadingSingle}
                    onClick={async () => {
                      setDownloadingSingle(true);
                      try {
                        await downloadSinglePreviewZip(
                          preview.recipe.physics,
                          preview.recipe.seed,
                          preview.recipe.recipe_id
                        );
                      } finally {
                        setDownloadingSingle(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {downloadingSingle ? "Zipping..." : "Strip + Truth .ZIP"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJson((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-300 hover:border-cyan-500/40"
                  >
                    <Code2 className="h-3.5 w-3.5 text-cyan-400" />
                    {showJson ? "Hide Scene JSON" : "Scene Graph JSON"}
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl">
                <div
                  className={
                    isUpdatingPreview
                      ? "opacity-55 transition-opacity duration-200 pointer-events-none"
                      : "opacity-100 transition-opacity duration-200"
                  }
                >
                  <XRayOverlayCanvas
                    imageB64={preview.image_b64}
                    normalMapB64={preview.normal_map_b64}
                    glareMapB64={preview.glare_map_b64}
                    recipe={preview.recipe}
                  />
                </div>

                {isUpdatingPreview && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#060d1c]/35 backdrop-blur-[2px]">
                    <span aria-hidden="true" className="glare-flare-beam" />
                    <div className="relative z-10 flex items-center gap-3 rounded-2xl border border-white/25 bg-[#0b1326]/90 px-5 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
                      <Loader2 className="h-5 w-5 animate-spin text-cyan-300 shrink-0" />
                      <div>
                        <p className="text-xs font-semibold text-white">
                          {loadingPreview
                            ? "Generating Updated Physics Strip..."
                            : "Buffering Shader Settings..."}
                        </p>
                        <p className="font-mono text-[11px] text-cyan-200/85">
                          Glare {Math.round(physics.glare_intensity * 100)}% · Folds{" "}
                          {physics.fold_count}×{physics.fold_angle_deg.toFixed(0)}° · Tilt{" "}
                          {physics.camera_tilt_deg.toFixed(0)}°
                          {loadingPreview
                            ? ` · ${(renderElapsedMs / 1000).toFixed(1)}s`
                            : ""}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 4 Deterministic Verifiable Ground-Truth Tasks */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Compiled Deterministic Evaluation Tasks (Zero LLM Answer Generation)
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {preview.tasks.map((t) => (
                  <div
                    key={t.task_id}
                    className="flex flex-col justify-between rounded-lg border border-slate-800 bg-slate-950/70 p-3"
                  >
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-cyan-300">
                          {t.category_label}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {t.failure_taxonomy_label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-200">{t.question}</p>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 font-mono text-xs">
                      <span className="text-slate-400">Truth:</span>
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-bold text-emerald-300 border border-emerald-500/30">
                        {t.ground_truth_display}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {showJson && (
              <pre className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] text-cyan-200">
                {JSON.stringify(preview.recipe, null, 2)}
              </pre>
            )}

            {/* Batch Gallery Preview Strip */}
            {batchJob?.sample_gallery && batchJob.sample_gallery.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Latest GPU Batch Artifacts ({batchJob.batch_id} ·{" "}
                    {batchJob.gpu_throughput_ips.toFixed(1)} img/s)
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400">
                    Click any sample to load seed
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                  {batchJob.sample_gallery.slice(0, 12).map((s) => (
                    <button
                      key={s.recipe_id}
                      type="button"
                      onClick={() => requestNewSeed(s.recipe.seed)}
                      className="group overflow-hidden rounded-lg border border-slate-800 bg-slate-950 text-left hover:border-cyan-400/60 transition"
                    >
                      <img
                        src={assetUrl(s.image_url)}
                        alt={s.recipe_id}
                        className="aspect-[3/2] w-full object-cover group-hover:scale-105 transition"
                      />
                      <div className="p-1.5 font-mono text-[10px]">
                        <div className="truncate font-semibold text-slate-200">
                          {s.recipe.metadata.brand_name}
                        </div>
                        <div className="text-slate-400">
                          g={Math.round(s.glare_intensity * 100)}% ·{" "}
                          {s.degradation_bucket}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="relative overflow-hidden flex h-96 flex-col items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 font-mono text-xs text-slate-300">
            <div className="animate-buffer-bar absolute top-0 left-0 h-0.5 rounded-full bg-gradient-to-r from-cyan-400 via-white to-sky-400" />
            <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
            <div className="text-center">
              <p className="font-sans text-sm font-semibold text-white">
                Generating Initial Medicine Strip...
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Initializing CUDA physics &amp; optical shaders
                {loadingPreview ? ` · ${(renderElapsedMs / 1000).toFixed(1)}s` : ""}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function SliderRow({
  label,
  valueDisplay,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  valueDisplay: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-semibold text-cyan-300">{valueDisplay}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="synth-slider w-full"
      />
    </label>
  );
}

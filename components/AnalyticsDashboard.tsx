"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Download,
  RefreshCw,
  Swords,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { assetUrl, fetchAnalytics, getAnalyticsExportUrl } from "@/lib/api";
import type { AnalyticsSummary, FailureGalleryItem } from "@/lib/types";

const MODEL_COLORS: Record<string, string> = {
  "gemini-2.5-flash": "#22d3ee",
  "gpt-4o": "#10b981",
  "claude-3-7-sonnet": "#a78bfa",
  "qwen2.5-vl-72b": "#f59e0b",
};

interface AnalyticsDashboardProps {
  onNavigateArena: () => void;
}

export function AnalyticsDashboard({ onNavigateArena }: AnalyticsDashboardProps) {
  const [data, setData] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [filterCategory, setFilterCategory] = useState<string>("ALL");
  const [selectedFailure, setSelectedFailure] = useState<FailureGalleryItem | null>(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchAnalytics();
      setData(res);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetchAnalytics()
      .then((res) => {
        if (alive) setData(res);
      })
      .catch(() => {
        // Handled gracefully when backend is unavailable
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!data || data.total_evaluations === 0) {
    return (
      <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-center gap-4 px-4 py-20 text-center">
        <BarChart3 className="h-12 w-12 text-slate-600" />
        <h2 className="text-lg font-bold text-slate-200">
          No Evaluation Telemetry Logged Yet
        </h2>
        <p className="max-w-md text-xs text-slate-400">
          Run an Adversarial Benchmark Arena evaluation first to generate Accuracy vs.
          Glare/Crinkle curves, failure taxonomy matrices, and clickable failure case galleries.
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onNavigateArena}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition"
          >
            <Swords className="h-4 w-4" />
            Go to Adversarial Arena
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>
    );
  }

  const models = data.models ?? [];
  const filteredFailures =
    filterCategory === "ALL"
      ? data.failure_gallery
      : data.failure_gallery.filter((f) => f.failure_category === filterCategory);

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5 px-4 py-5">
      {/* Top KPI Cards */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100">
            Failure Taxonomy &amp; Physics Degradation Analytics
          </h2>
          <p className="font-mono text-xs text-slate-400">
            Aggregated across {data.total_evaluations} deterministic VLM evaluations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={getAnalyticsExportUrl("csv")}
            download="phagusynth_eval_results.csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Export Eval .CSV
          </a>
          <a
            href={getAnalyticsExportUrl("json")}
            download="phagusynth_eval_results.json"
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Export .JSON
          </a>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-500/40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh Analytics
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.model_summary.map((ms) => (
          <div
            key={ms.model_id}
            className="rounded-xl border border-slate-800 bg-slate-900/60 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">{ms.model_name}</span>
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: MODEL_COLORS[ms.model_id] || "#22d3ee" }}
              />
            </div>
            <div className="mt-2 flex items-baseline justify-between font-mono">
              <span className="text-2xl font-bold text-slate-100">
                {ms.accuracy_pct}%
              </span>
              <span className="text-xs text-slate-400">
                {ms.passed}/{ms.total} · {ms.avg_latency_ms}ms avg
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Accuracy vs Physics Degradation Multi-Line Curves */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            Accuracy (%) vs. Foil Glare Intensity (0.0 → 1.0)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.glare_curve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="level" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {models.map((m) => (
                  <Line
                    key={m.id}
                    type="monotone"
                    dataKey={m.id}
                    name={m.name}
                    stroke={MODEL_COLORS[m.id] || "#22d3ee"}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            Accuracy (%) vs. Foil Crinkle Depth (0.0 → 1.0)
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.crinkle_curve}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="level" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {models.map((m) => (
                  <Line
                    key={m.id}
                    type="monotone"
                    dataKey={m.id}
                    name={m.name}
                    stroke={MODEL_COLORS[m.id] || "#22d3ee"}
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bucket Comparison + Error Breakdown Matrix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-6">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            Degradation Bucket Accuracy
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.bucket_accuracy}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    fontSize: "12px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "11px" }} />
                {models.map((m) => (
                  <Bar
                    key={m.id}
                    dataKey={m.id}
                    name={m.name}
                    fill={MODEL_COLORS[m.id] || "#22d3ee"}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 lg:col-span-6">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-300">
            Error Breakdown Matrix (Failure Count by Taxonomy)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Failure Category</th>
                  {models.map((m) => (
                    <th key={m.id} className="py-2 pr-3">
                      {m.name}
                    </th>
                  ))}
                  <th className="py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.failure_matrix.map((row) => (
                  <tr key={String(row.failure_category)} className="hover:bg-slate-800/30">
                    <td className="py-3 pr-3 font-semibold text-rose-300">
                      {String(row.failure_category)}
                    </td>
                    {models.map((m) => (
                      <td key={m.id} className="py-3 pr-3 text-slate-200">
                        {Number(row[m.id] ?? 0)}
                      </td>
                    ))}
                    <td className="py-3 font-bold text-amber-300">
                      {Number(row.total ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Clickable Failure Case Gallery */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Clickable Failure Case Gallery ({filteredFailures.length})
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              "ALL",
              "Glare Hallucination",
              "Counting Error",
              "Dosage Misread",
              "Spatial Grounding Miss",
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  filterCategory === cat
                    ? "bg-rose-500/20 text-rose-200 border border-rose-500/40"
                    : "bg-slate-950 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {filteredFailures.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSelectedFailure(f)}
              className="group overflow-hidden rounded-xl border border-slate-800 bg-slate-950/80 text-left hover:border-rose-500/50 transition"
            >
              <img
                src={assetUrl(f.image_url)}
                alt={f.task_id}
                className="aspect-[3/2] w-full object-cover group-hover:scale-105 transition"
              />
              <div className="space-y-1 p-3 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-300">
                    {f.failure_category}
                  </span>
                  <span className="text-slate-400">{f.model_name}</span>
                </div>
                <div className="text-slate-300 truncate">
                  Truth:{" "}
                  <span className="text-emerald-300 font-semibold">
                    {f.ground_truth}
                  </span>{" "}
                  · Pred:{" "}
                  <span className="text-rose-300 font-semibold">
                    {f.normalized_prediction}
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  glare={Math.round(f.glare_intensity * 100)}% · crinkle=
                  {Math.round(f.crinkle_depth * 100)}% · tilt=
                  {f.camera_tilt_deg.toFixed(0)}°
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Failure Inspection Modal */}
      {selectedFailure && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-w-3xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-xs font-bold text-rose-300">
                  {selectedFailure.failure_category}
                </span>
                <span className="ml-2 font-mono text-xs text-slate-300">
                  {selectedFailure.model_name} · {selectedFailure.degradation_bucket}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFailure(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <img
              src={assetUrl(selectedFailure.image_url)}
              alt={selectedFailure.task_id}
              className="w-full rounded-xl border border-slate-800"
            />

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 font-mono text-xs">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3">
                <div className="text-[10px] uppercase text-emerald-400">
                  Deterministic Ground Truth
                </div>
                <div className="mt-1 text-base font-bold text-emerald-200">
                  {selectedFailure.ground_truth}
                </div>
              </div>
              <div className="rounded-lg border border-rose-500/30 bg-rose-950/30 p-3">
                <div className="text-[10px] uppercase text-rose-400">
                  Model Hallucination ({selectedFailure.model_name})
                </div>
                <div className="mt-1 text-base font-bold text-rose-200">
                  {selectedFailure.raw_response}
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-300">
              <strong className="text-slate-100">Prompt:</strong>{" "}
              {selectedFailure.question}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

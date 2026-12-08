"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Layers, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import type { SceneGraphRecipe } from "@/lib/types";

interface XRayOverlayCanvasProps {
  imageB64: string;
  normalMapB64?: string | null;
  glareMapB64?: string | null;
  recipe: SceneGraphRecipe;
  compact?: boolean;
  highlightBox?: [number, number, number, number] | null;
}

type LayerMode = "rgb" | "normals" | "glare";

export function XRayOverlayCanvas({
  imageB64,
  normalMapB64,
  glareMapB64,
  recipe,
  compact = false,
  highlightBox = null,
}: XRayOverlayCanvasProps) {
  const [inspectTruth, setInspectTruth] = useState(true);
  const [layerMode, setLayerMode] = useState<LayerMode>("rgb");
  const [hoveredInfo, setHoveredInfo] = useState<{
    label: string;
    detail: string;
    bbox: number[];
    occ: number;
  } | null>(null);

  const activeB64 =
    layerMode === "normals" && normalMapB64
      ? normalMapB64
      : layerMode === "glare" && glareMapB64
      ? glareMapB64
      : imageB64;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1">
          <button
            type="button"
            onClick={() => setLayerMode("rgb")}
            className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
              layerMode === "rgb"
                ? "bg-slate-700 text-white"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            RGB Optics
          </button>
          {normalMapB64 && (
            <button
              type="button"
              onClick={() => setLayerMode("normals")}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                layerMode === "normals"
                  ? "bg-indigo-500/30 text-indigo-200 border border-indigo-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Normal Field N(x,y)
            </button>
          )}
          {glareMapB64 && (
            <button
              type="button"
              onClick={() => setLayerMode("glare")}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition ${
                layerMode === "glare"
                  ? "bg-amber-500/30 text-amber-200 border border-amber-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Specular Glare Map
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold border ${
              recipe.evidence_guaranteed
                ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                : "bg-amber-500/15 text-amber-300 border-amber-500/30"
            }`}
          >
            {recipe.evidence_guaranteed ? (
              <ShieldCheck className="h-3 w-3" />
            ) : (
              <ShieldAlert className="h-3 w-3" />
            )}
            Evidence Check: {(recipe.max_target_occlusion * 100).toFixed(1)}% occ
          </span>

          <button
            type="button"
            onClick={() => setInspectTruth((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition border ${
              inspectTruth
                ? "bg-cyan-500/20 text-cyan-200 border-cyan-400/50 shadow-[0_0_14px_rgba(34,211,238,0.2)]"
                : "bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-800"
            }`}
          >
            {inspectTruth ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Inspect Truth (X-Ray)
          </button>
        </div>
      </div>

      {/* Image + SVG Warped Ground-Truth Overlay */}
      <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-black shadow-2xl">
        <img
          src={`data:image/jpeg;base64,${activeB64}`}
          alt={recipe.metadata.brand_name}
          className="block w-full h-auto select-none"
        />

        {inspectTruth && (
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full pointer-events-auto"
          >
            {/* Optional subtle surface-normal vector grid markers */}
            {!compact && (
              <g opacity={0.28} stroke="#38bdf8" strokeWidth={1.2}>
                {[220, 380, 540, 700].map((y) =>
                  [180, 320, 460, 600, 740, 840].map((x) => (
                    <g key={`${x}-${y}`}>
                      <circle cx={x} cy={y} r={2.2} fill="#38bdf8" />
                      <line
                        x1={x}
                        y1={y}
                        x2={x + Math.round(recipe.camera_yaw_deg * 0.7)}
                        y2={y - Math.round(recipe.camera_pitch_deg * 0.7) - 10}
                      />
                    </g>
                  ))
                )}
              </g>
            )}

            {/* User-defined blister packaging sections (when configured) */}
            {recipe.sections?.map((sec) => {
              const sbox = sec.bbox_warped?.length === 4 ? sec.bbox_warped : sec.bbox_prewarp;
              if (!sbox || sbox.length !== 4) return null;
              const [ymin, xmin, ymax, xmax] = sbox;
              return (
                <g
                  key={`sec-${sec.section_index}`}
                  onMouseEnter={() =>
                    setHoveredInfo({
                      label: `Section: ${sec.name} (${sec.pill_type})`,
                      detail: `Cols ${sec.col_start + 1}-${sec.col_end + 1} · Intact=${sec.intact_count}, Popped=${sec.popped_count}`,
                      bbox: [ymin, xmin, ymax, xmax],
                      occ: 0,
                    })
                  }
                  onMouseLeave={() => setHoveredInfo(null)}
                >
                  <rect
                    x={xmin}
                    y={ymin}
                    width={Math.max(1, xmax - xmin)}
                    height={Math.max(1, ymax - ymin)}
                    fill="rgba(251,146,60,0.04)"
                    stroke="#fb923c"
                    strokeWidth={2}
                    strokeDasharray="10 5"
                  />
                  {!compact && (
                    <text
                      x={xmin + 6}
                      y={Math.max(18, ymin - 6)}
                      fill="#fdba74"
                      fontSize={14}
                      fontWeight={800}
                      fontFamily="monospace"
                    >
                      [{sec.name} · {sec.intact_count} INTACT]
                    </text>
                  )}
                </g>
              );
            })}

            {/* Blister pocket warped bounding boxes */}
            {recipe.slots.map((slot) => {
              const [ymin, xmin, ymax, xmax] =
                slot.bbox_warped.length === 4 ? slot.bbox_warped : slot.bbox_prewarp;
              const stroke =
                slot.state === 0 ? "#10b981" : slot.state === 1 ? "#f43f5e" : "#f59e0b";
              const fill =
                slot.state === 0
                  ? "rgba(16,185,129,0.08)"
                  : slot.state === 1
                  ? "rgba(244,63,94,0.16)"
                  : "rgba(245,158,11,0.14)";
              return (
                <g
                  key={`slot-${slot.index}`}
                  onMouseEnter={() =>
                    setHoveredInfo({
                      label: `Pocket #${slot.index + 1} (${slot.state_label.toUpperCase()})`,
                      detail: `Row ${slot.row + 1}, Col ${slot.col + 1} · state=${slot.state}`,
                      bbox: [ymin, xmin, ymax, xmax],
                      occ: slot.occlusion_ratio,
                    })
                  }
                  onMouseLeave={() => setHoveredInfo(null)}
                >
                  <rect
                    x={xmin}
                    y={ymin}
                    width={Math.max(1, xmax - xmin)}
                    height={Math.max(1, ymax - ymin)}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={2.5}
                    strokeDasharray={slot.state === 1 ? "8 4" : undefined}
                  />
                  {!compact && (
                    <text
                      x={xmin + 4}
                      y={Math.max(16, ymin - 4)}
                      fill={stroke}
                      fontSize={16}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      {slot.state === 0 ? "INTACT" : slot.state === 1 ? "POPPED" : "CRUSHED"}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Text field warped bounding boxes */}
            {Object.values(recipe.text_fields).map((tf) => {
              const [ymin, xmin, ymax, xmax] =
                tf.bbox_warped.length === 4 ? tf.bbox_warped : tf.bbox_prewarp;
              const isKey = tf.field_name === "exp_date" || tf.field_name === "dosage" || tf.field_name === "batch_number";
              const stroke = isKey ? "#22d3ee" : "#94a3b8";
              return (
                <g
                  key={tf.field_name}
                  onMouseEnter={() =>
                    setHoveredInfo({
                      label: `Field: ${tf.field_name} (${tf.rotation_deg}°)`,
                      detail: tf.text,
                      bbox: [ymin, xmin, ymax, xmax],
                      occ: tf.occlusion_ratio,
                    })
                  }
                  onMouseLeave={() => setHoveredInfo(null)}
                >
                  <rect
                    x={xmin}
                    y={ymin}
                    width={Math.max(1, xmax - xmin)}
                    height={Math.max(1, ymax - ymin)}
                    fill="rgba(34,211,238,0.08)"
                    stroke={stroke}
                    strokeWidth={isKey ? 2.5 : 1.5}
                  />
                  {!compact && isKey && (
                    <text
                      x={xmin + 3}
                      y={Math.min(990, ymax + 16)}
                      fill="#67e8f9"
                      fontSize={14}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      {tf.field_name.toUpperCase()}: {tf.text}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Optional highlight box (e.g. target grounding box in Arena) */}
            {highlightBox && (
              <rect
                x={highlightBox[1]}
                y={highlightBox[0]}
                width={Math.max(1, highlightBox[3] - highlightBox[1])}
                height={Math.max(1, highlightBox[2] - highlightBox[0])}
                fill="rgba(250,204,21,0.18)"
                stroke="#facc15"
                strokeWidth={4}
              />
            )}
          </svg>
        )}

        {/* Hover Inspector Tooltip Pill */}
        {hoveredInfo && (
          <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/40 bg-slate-950/90 px-3 py-2 font-mono text-xs backdrop-blur-md">
            <div>
              <span className="font-bold text-cyan-300">{hoveredInfo.label}</span>
              <span className="ml-2 text-slate-300">{hoveredInfo.detail}</span>
            </div>
            <div className="text-slate-400">
              bbox=[{hoveredInfo.bbox.join(", ")}] · occ={(hoveredInfo.occ * 100).toFixed(1)}%
            </div>
          </div>
        )}
      </div>

      {/* Legend + Trap Pills */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              Intact ({recipe.slots.filter((s) => s.state === 0).length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
              Popped ({recipe.slots.filter((s) => s.state === 1).length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" />
              Crushed ({recipe.slots.filter((s) => s.state === 2).length})
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
              Warped Text ROIs
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
            {recipe.traps.lookalike_trap_active && (
              <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-2 py-0.5 text-purple-300 border border-purple-500/30">
                <Sparkles className="h-3 w-3" />
                Lookalike Seam: {recipe.traps.lookalike_pairs_used.join(", ")}
              </span>
            )}
            {recipe.traps.orientation_trap_active && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-amber-300 border border-amber-500/30">
                <Layers className="h-3 w-3" />
                EXP Rotated {recipe.traps.exp_rotation_deg}°
              </span>
            )}
            <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
              Bucket: {recipe.degradation_bucket}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

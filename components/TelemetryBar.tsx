"use client";

import React, { useState } from "react";
import {
  Activity,
  Cloud,
  Cpu,
  FlaskConical,
  Gauge,
  Home as HomeIcon,
  LineChart as LineChartIcon,
  Settings2,
  ShieldCheck,
  Swords,
  Zap,
} from "lucide-react";
import {
  clearRuntimeApiBase,
  getApiBase,
  isRemoteHttpsWithoutBackend,
  setRuntimeApiBase,
} from "@/lib/api";
import type { TelemetrySnapshot } from "@/lib/types";

export type ScreenTab = "home" | "studio" | "arena" | "analytics";

interface TelemetryBarProps {
  activeTab: ScreenTab;
  onSelectTab: (tab: ScreenTab) => void;
  telemetry: TelemetrySnapshot | null;
  wsConnected: boolean;
  onEndpointChanged?: () => void;
}

export function TelemetryBar({
  activeTab,
  onSelectTab,
  telemetry,
  wsConnected,
  onEndpointChanged,
}: TelemetryBarProps) {
  const [showEndpointPopover, setShowEndpointPopover] = useState(false);
  const [endpointDraft, setEndpointDraft] = useState("");

  const vramUsed = telemetry?.vram_used_mb ?? 0;
  const vramTotal = telemetry?.vram_total_mb ?? 4096;
  const vramPct = telemetry?.vram_percent ?? 0;
  const gpuUtil = telemetry?.gpu_utilization_pct ?? 0;
  const ips = telemetry?.throughput_ips ?? 0;
  const needsBackendUrl = isRemoteHttpsWithoutBackend();
  const isCpuCloud = Boolean(wsConnected && telemetry && !telemetry.cuda_available);

  const openPopover = () => {
    setEndpointDraft(getApiBase());
    setShowEndpointPopover((prev) => !prev);
  };

  const handleSaveEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    if (endpointDraft.trim()) {
      setRuntimeApiBase(endpointDraft);
      setShowEndpointPopover(false);
      onEndpointChanged?.();
    }
  };

  const handleResetEndpoint = () => {
    clearRuntimeApiBase();
    setEndpointDraft(getApiBase());
    setShowEndpointPopover(false);
    onEndpointChanged?.();
  };

  const navItems: { id: ScreenTab; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: "Home", icon: <HomeIcon className="h-3.5 w-3.5" /> },
    { id: "studio", label: "Live Factory Studio", icon: <FlaskConical className="h-3.5 w-3.5" /> },
    { id: "arena", label: "Adversarial Arena", icon: <Swords className="h-3.5 w-3.5" /> },
    { id: "analytics", label: "Failure Analytics", icon: <LineChartIcon className="h-3.5 w-3.5" /> },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-sky-900/50 bg-[#020814]/88 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand & Nav */}
        <div className="flex flex-wrap items-center gap-4 lg:gap-6">
          <button
            type="button"
            onClick={() => onSelectTab("home")}
            className="flex items-center gap-2.5 text-left group"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/40 bg-gradient-to-br from-sky-500/20 via-blue-600/20 to-orange-500/20 text-sky-300 shadow-[0_0_18px_rgba(14,165,233,0.22)] group-hover:border-orange-400/60 transition">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-bold tracking-tight text-white">
                  PhaguSynth
                </span>
                <span className="rounded-md bg-gradient-to-r from-sky-500/20 to-orange-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-orange-300 border border-orange-400/35">
                  Innodata × H2S
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Adversarial Visual Task Factory &amp; VLM Forensics
              </p>
            </div>
          </button>

          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-800/90 bg-[#061226]/90 p-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-gradient-to-r from-sky-500/25 to-blue-600/25 text-sky-200 border border-sky-400/45 shadow-[0_0_12px_rgba(56,189,248,0.18)]"
                      : "text-slate-400 hover:text-slate-100 border border-transparent"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Live Telemetry & Cloud Run Endpoint Indicator (hidden on clean Home page) */}
        {activeTab !== "home" && (
          <div className="relative flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#061226]/90 px-3 py-1.5 font-mono text-[11px]">
          <div className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                telemetry?.cuda_available && wsConnected
                  ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                  : isCpuCloud
                  ? "bg-sky-400 shadow-[0_0_8px_#38bdf8]"
                  : "bg-orange-400"
              }`}
            />
            {isCpuCloud ? (
              <Cloud className="h-3.5 w-3.5 text-sky-400" />
            ) : (
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
            )}
            <span className="max-w-[165px] truncate text-slate-200">
              {needsBackendUrl
                ? "Set Cloud Run URL"
                : telemetry?.device_name === "CPU Fallback"
                ? "Cloud CPU Engine"
                : telemetry?.device_name || "Connecting API..."}
            </span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          {/* VRAM / Compute Bar */}
          <div className="hidden sm:flex items-center gap-2">
            <span className="text-slate-400">VRAM</span>
            <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-blue-500 to-orange-400 transition-all duration-300"
                style={{ width: `${Math.min(100, vramPct)}%` }}
              />
            </div>
            <span className="text-slate-200">
              {Math.round(vramUsed)}/{Math.round(vramTotal)} MB
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-800" />

          <div className="flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span className="text-slate-400">CUDA</span>
            <span className="text-emerald-300 font-semibold">{gpuUtil.toFixed(0)}%</span>
          </div>

          <div className="h-4 w-px bg-slate-800" />

          <div className="flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-orange-400" />
            <span className="text-slate-400">SPEED</span>
            <span className="text-orange-300 font-semibold">
              {ips > 0 ? `${ips.toFixed(1)} img/s` : "-- img/s"}
            </span>
          </div>

          <div className="hidden xl:flex items-center gap-1.5 border-l border-slate-800 pl-2.5 text-slate-400">
            <Gauge className="h-3.5 w-3.5 text-slate-400" />
            <span>{telemetry?.temperature_c ?? 0}°C</span>
          </div>

          <button
            type="button"
            onClick={openPopover}
            title="Configure Cloud Run Backend API URL"
            className="ml-1 inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-sky-400/60 hover:text-sky-200 transition"
          >
            <Settings2 className="h-3 w-3" />
            API
          </button>

          {showEndpointPopover && (
            <form
              onSubmit={handleSaveEndpoint}
              className="absolute right-0 top-11 z-50 w-80 rounded-xl border border-sky-800/80 bg-[#051228] p-3.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-xs font-bold text-white">
                  Backend Endpoint (Cloud Run / Local)
                </span>
                <span className="text-[10px] text-sky-400">
                  {wsConnected ? "Connected" : "Offline"}
                </span>
              </div>
              <input
                type="url"
                value={endpointDraft}
                onChange={(e) => setEndpointDraft(e.target.value)}
                placeholder="https://phagusynth-backend-757402049146.europe-west1.run.app"
                className="mb-2.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-slate-100 outline-none focus:border-sky-400"
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleResetEndpoint}
                  className="rounded-md border border-slate-700 px-2.5 py-1 text-[10px] text-slate-300 hover:text-white"
                >
                  Reset Default
                </button>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowEndpointPopover(false)}
                    className="rounded-md px-2.5 py-1 text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="rounded-md bg-gradient-to-r from-sky-500 to-blue-600 px-3 py-1 text-[10px] font-bold text-white hover:brightness-110"
                  >
                    Save &amp; Connect
                  </button>
                </div>
              </div>
            </form>
          )}
          </div>
        )}
      </div>
    </header>
  );
}

"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  FlaskConical,
  Gauge,
  Home as HomeIcon,
  LineChart as LineChartIcon,
  Lock,
  RefreshCw,
  Swords,
  Zap,
} from "lucide-react";
import { formatGpuName } from "@/lib/api";
import type {
  ComputeServerId,
  ComputeServerState,
  TelemetrySnapshot,
} from "@/lib/types";
import {
  CloudRunIcon,
  GoogleCloudIcon,
  InnodataLogoIcon,
  NvidiaIcon,
  WorkstationGpuIcon,
} from "./BrandIcons";

export type ScreenTab = "home" | "studio" | "arena" | "analytics";

interface TelemetryBarProps {
  activeTab: ScreenTab;
  onSelectTab: (tab: ScreenTab) => void;
  telemetry: TelemetrySnapshot | null;
  wsConnected: boolean;
  activeServerId: ComputeServerId | null;
  serverStates: Record<ComputeServerId, ComputeServerState>;
  onSelectServer: (id: ComputeServerId) => void;
  pendingCloudConfirm: boolean;
  wakingCloud: boolean;
  cloudWakeError: string | null;
  onConfirmCloudSwitch: () => void;
  onCancelCloudConfirm: () => void;
  onRefreshServers: () => void;
  probingServers: boolean;
  switchNotice?: string | null;
}

const SERVER_DISPLAY_ORDER: ComputeServerId[] = ["ngrok", "local", "cloudrun"];

function ServerBrandIcon({
  id,
  className = "h-5 w-5",
}: {
  id: ComputeServerId;
  className?: string;
}) {
  if (id === "ngrok") return <NvidiaIcon className={className} />;
  if (id === "local") return <WorkstationGpuIcon className={className} />;
  return <GoogleCloudIcon className={className} />;
}

interface CompartmentStyle {
  selectedSurface: string;
  readySurface: string;
  iconSurface: string;
  activeRing: string;
  accentLabel: string;
}

const COMPARTMENT_STYLES: Record<ComputeServerId, CompartmentStyle> = {
  ngrok: {
    selectedSurface:
      "border-white/75 bg-gradient-to-br from-white/[0.12] via-white/[0.04] to-[#11192c] shadow-[0_2px_24px_rgba(255,255,255,0.11)]",
    readySurface:
      "border-white/[0.08] bg-[#11192c]/85 hover:border-white/35 hover:bg-white/[0.06]",
    iconSurface: "bg-[#76B900]/14 border-[#76B900]/35",
    activeRing: "ring-1 ring-white/35",
    accentLabel: "text-[#9be12b]",
  },
  local: {
    selectedSurface:
      "border-white/75 bg-gradient-to-br from-white/[0.12] via-white/[0.04] to-[#11192c] shadow-[0_2px_24px_rgba(255,255,255,0.11)]",
    readySurface:
      "border-white/[0.08] bg-[#11192c]/85 hover:border-white/35 hover:bg-white/[0.06]",
    iconSurface: "bg-[#8AB4F8]/14 border-[#8AB4F8]/35",
    activeRing: "ring-1 ring-white/35",
    accentLabel: "text-[#aecbfa]",
  },
  cloudrun: {
    selectedSurface:
      "border-white/70 bg-gradient-to-br from-white/[0.11] via-amber-400/[0.06] to-[#151824] shadow-[0_2px_24px_rgba(255,255,255,0.1)]",
    readySurface:
      "border-white/[0.08] bg-[#11192c]/85 hover:border-amber-300/45 hover:bg-[#191b27]",
    iconSurface: "bg-[#4285F4]/14 border-[#4285F4]/35",
    activeRing: "ring-1 ring-white/30",
    accentLabel: "text-amber-300",
  },
};

function GreenLiveBeep() {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
    </span>
  );
}

export function TelemetryBar({
  activeTab,
  onSelectTab,
  telemetry,
  wsConnected,
  activeServerId,
  serverStates,
  onSelectServer,
  pendingCloudConfirm,
  wakingCloud,
  cloudWakeError,
  onConfirmCloudSwitch,
  onCancelCloudConfirm,
  onRefreshServers,
  probingServers,
  switchNotice,
}: TelemetryBarProps) {
  const vramUsed = telemetry?.vram_used_mb ?? 0;
  const vramTotal =
    telemetry?.vram_total_mb ?? (activeServerId === "cloudrun" ? 1024 : 4096);
  const vramPct = telemetry?.vram_percent ?? 0;
  const gpuUtil = telemetry?.gpu_utilization_pct ?? 0;
  const ips = telemetry?.throughput_ips ?? 0;

  const navItems: { id: ScreenTab; label: string; icon: React.ReactNode }[] = [
    { id: "home", label: "Home", icon: <HomeIcon className="h-4 w-4" /> },
    {
      id: "studio",
      label: "Live Factory Studio",
      icon: <FlaskConical className="h-4 w-4" />,
    },
    {
      id: "arena",
      label: "Adversarial Arena",
      icon: <Swords className="h-4 w-4" />,
    },
    {
      id: "analytics",
      label: "Failure Analytics",
      icon: <LineChartIcon className="h-4 w-4" />,
    },
  ];

  const activeServerState = activeServerId ? serverStates[activeServerId] : null;
  const ngrokState = serverStates.ngrok;
  const localState = serverStates.local;
  const cloudState = serverStates.cloudrun;
  const ngrokLive = ngrokState?.status === "online";
  const localLive = localState?.status === "online";
  const cloudConnected =
    activeServerId === "cloudrun" && cloudState?.status === "online";

  const cleanedDeviceName = formatGpuName(telemetry?.device_name);
  const displayDeviceName =
    activeServerId === "cloudrun"
      ? "Google Cloud Run · 1 GB RAM · 2 vCPU"
      : cleanedDeviceName === "CPU Fallback"
      ? "Local Workstation · CPU Mode"
      : cleanedDeviceName ||
        (activeServerId === "ngrok"
          ? "NVIDIA GeForce RTX 3050 Ti"
          : "Connecting Compute Engine...");

  return (
    <>
      {/* Material Design 3 Top Navigation Header + Slow Infrastructure Marquee */}
      <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0b111e]/92 backdrop-blur-xl">
        {/* Slow Tonal Notice Strip (Single Pass, Pause on Hover) */}
        <div className="marquee-wrapper overflow-hidden border-b border-white/[0.06] bg-[#0e1629] py-1.5">
          <div className="animate-marquee">
            <div className="flex shrink-0 items-center gap-3 px-4 text-[11px] font-medium text-slate-300 whitespace-nowrap">
              <GoogleCloudIcon className="h-3.5 w-3.5 shrink-0" />
              <span>
                Compute Policy ·{" "}
                <strong className="font-semibold text-[#9be12b]">
                  NVIDIA GeForce RTX 3050 Ti
                </strong>{" "}
                connects free whenever live ·{" "}
                <strong className="font-semibold text-white">
                  Google Cloud Run (1 GB RAM · 2 vCPU · asia-south1 Mumbai)
                </strong>{" "}
                stays offline at ₹0 until explicitly confirmed due to student costing constraints (CPU-only: Cloud Run GPU service unavailable in asia-south1 Mumbai by GCP).
              </span>
              <span className="text-slate-600">•</span>
              <span className="text-slate-300">
                Run{" "}
                <code className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[10px] text-[#aecbfa]">
                  .\start.ps1
                </code>{" "}
                locally for direct workstation GPU acceleration.
              </span>
            </div>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-[1880px] flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          {/* Left: Brand Identity */}
          <button
            type="button"
            onClick={() => onSelectTab("home")}
            className="flex items-center text-left group cursor-pointer"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xl font-bold tracking-tight text-white">
                  PhaguSynth
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3 py-1 text-xs font-semibold text-slate-100">
                  <InnodataLogoIcon className="h-4 w-4" />
                  Innodata × H2S
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-300">
                Adversarial Visual Task Factory &amp; VLM Forensics
              </p>
            </div>
          </button>

          {/* Center: Luminous Frosted-Glass Segmented Navigation Bar */}
          <nav className="flex flex-wrap items-center gap-1 rounded-full border border-white/25 bg-gradient-to-b from-white/[0.14] to-white/[0.05] p-1.5 backdrop-blur-xl shadow-[0_4px_24px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.22)]">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? "bg-white text-slate-950 shadow-[0_2px_14px_rgba(255,255,255,0.3)]"
                      : "text-slate-200/85 hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Quiet Active Node Chip + Refresh Icon Button */}
          <div className="flex items-center gap-2.5">
            {switchNotice && (
              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-medium text-emerald-200">
                <GreenLiveBeep />
                {switchNotice}
              </span>
            )}

            {activeServerId ? (
              <div className="relative overflow-hidden inline-flex items-center gap-2.5 rounded-full border border-white/30 bg-white/[0.08] px-4 py-2 text-sm shadow-[0_0_16px_rgba(255,255,255,0.08)]">
                <span aria-hidden="true" className="glare-flare-beam" />
                <span className="relative z-10 inline-flex items-center gap-2">
                  <GreenLiveBeep />
                  <ServerBrandIcon id={activeServerId} className="h-5 w-5" />
                  <span className="whitespace-nowrap font-semibold text-white">
                    {activeServerState?.config.shortName}
                  </span>
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#11192c] px-4 py-2 text-sm text-slate-300">
                {wakingCloud ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin text-amber-300" />
                    <span className="text-amber-200 font-medium">Pinging Cloud Run...</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-amber-300/85" />
                    <span className="font-medium">Standby · ₹0</span>
                  </>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onRefreshServers}
              disabled={probingServers}
              title="Refresh free GPU node availability (Cloud Run stays locked until confirmed)"
              aria-label="Refresh free GPU nodes"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.12] bg-[#11192c] text-slate-200 transition hover:border-[#8AB4F8]/60 hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-4 w-4 ${probingServers ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>
      </header>

      {/* Clean Material 3 Compute Compartments & Conditional Cost Guardrail */}
      <section className="border-b border-white/[0.06] bg-[#0a101d]">
        <div className="mx-auto w-full max-w-[1880px] space-y-3 px-6 py-3">
          {/* 3 Clean Separated Compute Node Compartments */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {SERVER_DISPLAY_ORDER.map((serverId) => {
              const st = serverStates[serverId];
              if (!st) return null;

              const isCloud = serverId === "cloudrun";
              const isOnline = st.status === "online";
              const isChecking = st.status === "checking";
              const isStarting = st.status === "starting";
              const isStandby = st.status === "standby";
              const isSelected = activeServerId === serverId;
              const style = COMPARTMENT_STYLES[serverId];

              const clickable = isCloud ? !wakingCloud && !isSelected : isOnline;

              const subtitle = isCloud
                ? isStarting
                  ? "Verifying /api/health startup ping..."
                  : isStandby
                  ? "1 GB RAM · 2 vCPU · ₹12–17/dataset"
                  : isOnline
                  ? "1 GB RAM · 2 vCPU · asia-south1 (No GCP GPU)"
                  : st.reason || "Startup ping failed"
                : serverId === "ngrok"
                ? isOnline && st.detectedDevice
                  ? `${formatGpuName(st.detectedDevice)} · i7-12650H · 16 GB`
                  : "Intel i7-12650H · 16 GB RAM · CUDA"
                : isOnline && st.detectedDevice
                ? `${formatGpuName(st.detectedDevice)} · Direct :8000`
                : "Host Hardware · Run .\\start.ps1";

              const title =
                serverId === "ngrok"
                  ? "NVIDIA RTX 3050 Ti"
                  : serverId === "local"
                  ? "Local Workstation"
                  : "Google Cloud Run";

              return (
                <button
                  key={serverId}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={!clickable && !isSelected}
                  disabled={!clickable && !isSelected}
                  onClick={() => {
                    if (!clickable) return;
                    onSelectServer(serverId);
                  }}
                  className={`relative overflow-hidden flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    !isOnline && !isCloud
                      ? "cursor-not-allowed border-white/[0.05] bg-[#0e1526]/55 opacity-45"
                      : isSelected
                      ? `${style.selectedSurface} ${style.activeRing} cursor-default`
                      : clickable
                      ? `${style.readySurface} cursor-pointer`
                      : "cursor-wait border-amber-400/40 bg-[#1c1816]"
                  }`}
                >
                  {isSelected && isOnline && (
                    <>
                      <span aria-hidden="true" className="glare-flare-beam" />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/85 to-transparent"
                      />
                    </>
                  )}
                  <div className="relative z-10 flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        isOnline || isCloud
                          ? style.iconSurface
                          : "border-white/[0.06] bg-white/[0.03]"
                      }`}
                    >
                      <ServerBrandIcon id={serverId} className="h-5 w-5" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-white">
                          {title}
                        </span>
                        {isCloud && (
                          <CloudRunIcon className="h-3.5 w-3.5 shrink-0" />
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-400">
                        {subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Single Uncluttered Right Status Pill */}
                  <div className="relative z-10 flex shrink-0 items-center gap-2">
                    {isOnline ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                        <GreenLiveBeep />
                        {isCloud ? "Connected" : "Live"}
                        {st.latencyMs !== null && (
                          <span className="text-[10px] text-emerald-200/75">
                            · {st.latencyMs}ms
                          </span>
                        )}
                      </span>
                    ) : isStarting ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                        <RefreshCw className="h-3 w-3 animate-spin" />
                        Pinging
                      </span>
                    ) : isStandby ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-200">
                        <Lock className="h-3 w-3" />
                        Standby · ₹0
                      </span>
                    ) : isChecking ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-[11px] text-slate-300">
                        Checking
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-500">
                        Offline
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Explicit Confirmation Card Before Sending Any Request to Cloud Run */}
          {(pendingCloudConfirm || wakingCloud || cloudWakeError) && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-400/45 bg-[#1d1812]/90 px-4 py-3 text-xs">
              {wakingCloud ? (
                <div className="flex items-center gap-3">
                  <GoogleCloudIcon className="h-5 w-5 shrink-0" />
                  <RefreshCw className="h-4 w-4 animate-spin text-amber-300 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-amber-100">
                      Starting &amp; pinging Google Cloud Run...
                    </p>
                    <p className="text-xs text-amber-200/80">
                      Waiting for `/api/health` confirmation before connecting.
                    </p>
                  </div>
                </div>
              ) : cloudWakeError ? (
                <>
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
                    <div>
                      <p className="text-sm font-semibold text-rose-200">
                        Cloud Run ping did not succeed
                      </p>
                      <p className="text-xs text-rose-200/80">
                        {cloudWakeError} · Remains disconnected at ₹0.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onConfirmCloudSwitch}
                      className="rounded-full bg-amber-400/20 border border-amber-400/50 px-4 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-400/30 cursor-pointer"
                    >
                      Retry Ping
                    </button>
                    <button
                      type="button"
                      onClick={onCancelCloudConfirm}
                      className="rounded-full border border-white/15 bg-white/[0.05] px-4 py-1.5 text-xs font-medium text-slate-300 hover:text-white cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3">
                    <GoogleCloudIcon className="h-5 w-5 shrink-0" />
                    <div>
                      <p className="text-sm font-semibold text-amber-100">
                        Confirm switching to Google Cloud Run (~₹12–₹17 per dataset request)
                      </p>
                      <p className="text-xs text-amber-200/85">
                        This wakes the Google Cloud Run container and verifies startup before connecting.
                        {ngrokLive &&
                          " NVIDIA GeForce RTX 3050 Ti is currently live at ₹0 team cost."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onConfirmCloudSwitch}
                      className="rounded-full bg-amber-400 px-4 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300 cursor-pointer"
                    >
                      Yes, Switch &amp; Ping Cloud Run
                    </button>
                    <button
                      type="button"
                      onClick={onCancelCloudConfirm}
                      className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Active Cloud Run Team Cost Warning Banner */}
          {cloudConnected && !wakingCloud && !pendingCloudConfirm && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/45 bg-[#1b1611] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-xs text-amber-100">
                  <strong className="font-semibold text-amber-200">
                    Cloud Run Active (~₹12–₹17 per dataset request):
                  </strong>{" "}
                  Please use casually to protect team credits.
                  {ngrokLive &&
                    " NVIDIA RTX 3050 Ti is currently live — switch anytime for free CUDA speed."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {ngrokLive && (
                  <button
                    type="button"
                    onClick={() => onSelectServer("ngrok")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#76B900] px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-[#8ce000] cursor-pointer"
                  >
                    <NvidiaIcon className="h-3.5 w-3.5" />
                    Switch to RTX 3050 Ti (Free)
                  </button>
                )}
                {localLive && (
                  <button
                    type="button"
                    onClick={() => onSelectServer("local")}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#8AB4F8]/50 bg-[#1e3a6e] px-3.5 py-1.5 text-xs font-semibold text-[#d3e3fd] transition hover:bg-[#274b8d] cursor-pointer"
                  >
                    <WorkstationGpuIcon className="h-3.5 w-3.5" />
                    Switch to Local GPU (Free)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Clean Material Telemetry Readout on Active Workspace Tabs */}
          {activeTab !== "home" && activeServerId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#11192c]/90 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <GreenLiveBeep />
                  <ServerBrandIcon id={activeServerId} className="h-4 w-4" />
                  <span className="whitespace-nowrap font-semibold text-white">
                    {displayDeviceName}
                  </span>
                </div>

                <div className="h-3.5 w-px bg-white/10" />

                <div className="flex items-center gap-2">
                  <span className="text-slate-400">VRAM</span>
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4285F4] via-[#34A853] to-[#FBBC05] transition-all duration-300"
                      style={{ width: `${Math.min(100, vramPct)}%` }}
                    />
                  </div>
                  <span className="whitespace-nowrap font-mono text-[11px] text-slate-200">
                    {Math.round(vramUsed)} / {Math.round(vramTotal)} MB
                  </span>
                </div>

                <div className="h-3.5 w-px bg-white/10" />

                <div className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-slate-400">CUDA</span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-300">
                    {gpuUtil.toFixed(0)}%
                  </span>
                </div>

                <div className="h-3.5 w-px bg-white/10" />

                <div className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-slate-400">Speed</span>
                  <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-amber-200">
                    {ips > 0 ? `${ips.toFixed(1)} img/s` : "-- img/s"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 border-l border-white/10 pl-3 text-slate-300">
                  <Gauge className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-mono text-[11px]">
                    {telemetry?.temperature_c ?? 0}°C
                  </span>
                </div>
              </div>

              <span className="text-[11px] text-slate-400">
                {activeServerId === "cloudrun"
                  ? "Verified startup ping · zero idle polling"
                  : wsConnected
                  ? "Live stream active"
                  : "HTTP health telemetry"}
              </span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

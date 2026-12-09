"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Lock, RefreshCw } from "lucide-react";
import {
  GoogleCloudIcon,
  NvidiaIcon,
  WorkstationGpuIcon,
} from "@/components/BrandIcons";
import {
  fetchHealth,
  getActiveServerId,
  getInitialServerStates,
  getWsBase,
  isCloudAuthorized,
  probeAllFreeGpuServers,
  probeCloudRunAfterConfirmation,
  resolvePreferredFreeGpuId,
  setActiveServerId,
} from "@/lib/api";
import type {
  ComputeServerId,
  ComputeServerState,
  PhysicsParams,
  TelemetrySnapshot,
  VLMModelInfo,
} from "@/lib/types";
import { AnalyticsDashboard } from "@/components/AnalyticsDashboard";
import { BenchmarkArena } from "@/components/BenchmarkArena";
import { FactoryStudio } from "@/components/FactoryStudio";
import { HomeOverview } from "@/components/HomeOverview";
import { type ScreenTab, TelemetryBar } from "@/components/TelemetryBar";

export default function Home() {
  const [activeTab, setActiveTab] = useState<ScreenTab>("home");
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [models, setModels] = useState<VLMModelInfo[]>([]);
  const [studioPhysics, setStudioPhysics] = useState<PhysicsParams | undefined>(
    undefined
  );

  const [activeServerId, setActiveServerIdState] = useState<ComputeServerId | null>(
    () => getActiveServerId()
  );
  const [serverStates, setServerStates] = useState<
    Record<ComputeServerId, ComputeServerState>
  >(() => getInitialServerStates());
  const [initialProbeDone, setInitialProbeDone] = useState<boolean>(false);
  const [probingServers, setProbingServers] = useState<boolean>(false);
  const [switchNotice, setSwitchNotice] = useState<string | null>(null);

  // Strict opt-in confirmation & verified startup ping state for Google Cloud Run
  const [pendingCloudConfirm, setPendingCloudConfirm] = useState<boolean>(false);
  const [wakingCloud, setWakingCloud] = useState<boolean>(false);
  const [cloudWakeError, setCloudWakeError] = useState<string | null>(null);

  const manualSelectionRef = useRef<boolean>(false);

  // Support deep links like /?tab=studio or /?tab=arena without synchronous effect state updates
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "studio" || t === "arena" || t === "analytics" || t === "home") {
      const id = window.requestAnimationFrame(() => setActiveTab(t));
      return () => window.cancelAnimationFrame(id);
    }
  }, []);

  // Auto-dismiss transient switch badge
  useEffect(() => {
    if (!switchNotice) return;
    const timer = setTimeout(() => setSwitchNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [switchNotice]);

  const handleSelectTab = useCallback((tab: ScreenTab) => {
    setActiveTab(tab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "home") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tab);
      }
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const resetCloudRunToStandby = useCallback(() => {
    setServerStates((prev) => ({
      ...prev,
      cloudrun: {
        ...prev.cloudrun,
        status: "standby",
        latencyMs: null,
        detectedDevice: null,
        cudaAvailable: false,
        reason: "Confirmation required before waking Cloud Run",
      },
    }));
  }, []);

  const applyFreeGpuProbeResults = useCallback(
    (
      nextFreeStates: Record<ComputeServerId, ComputeServerState>,
      wasInitialRun: boolean
    ) => {
      setServerStates((prev) => ({
        ngrok: nextFreeStates.ngrok,
        local: nextFreeStates.local,
        cloudrun: prev.cloudrun,
      }));
      if (wasInitialRun) {
        setInitialProbeDone(true);
      }

      const currentId = getActiveServerId();
      if (currentId === "cloudrun" && isCloudAuthorized()) {
        // Respect explicitly confirmed Cloud Run session (cost warning + 1-click GPU switch stays visible)
        return;
      }

      if (manualSelectionRef.current && currentId && nextFreeStates[currentId]?.status === "online") {
        return;
      }
      manualSelectionRef.current = false;

      const preferredFree = resolvePreferredFreeGpuId(nextFreeStates);
      if (preferredFree !== currentId) {
        setActiveServerId(preferredFree);
        setActiveServerIdState(preferredFree);
        setWsConnected(false);
        setTelemetry(null);

        if (preferredFree === "ngrok" && !wasInitialRun) {
          setSwitchNotice("Auto-connected to NVIDIA GeForce RTX 3050 Ti (Live)");
        } else if (preferredFree === "local" && !wasInitialRun) {
          setSwitchNotice("Auto-connected to Local Workstation GPU");
        } else if (preferredFree === null && currentId !== null) {
          setSwitchNotice("GPU node went offline — Cloud Run kept standby at ₹0");
        }
      }
    },
    []
  );

  const handleRefreshServers = useCallback(async () => {
    setProbingServers(true);
    try {
      const nextStates = await probeAllFreeGpuServers();
      applyFreeGpuProbeResults(nextStates, false);
    } finally {
      setProbingServers(false);
    }
  }, [applyFreeGpuProbeResults]);

  const handleRequestCloudConfirm = useCallback(() => {
    setCloudWakeError(null);
    setPendingCloudConfirm(true);
  }, []);

  const handleCancelCloudConfirm = useCallback(() => {
    setPendingCloudConfirm(false);
    setCloudWakeError(null);
  }, []);

  const handleConfirmCloudSwitch = useCallback(async () => {
    setPendingCloudConfirm(false);
    setCloudWakeError(null);
    setWakingCloud(true);

    setServerStates((prev) => ({
      ...prev,
      cloudrun: {
        ...prev.cloudrun,
        status: "starting",
        latencyMs: null,
        reason: "Sending startup ping — awaiting /api/health...",
      },
    }));

    try {
      const res = await probeCloudRunAfterConfirmation();
      setServerStates((prev) => ({
        ...prev,
        cloudrun: res.state,
      }));

      if (res.state.status === "online") {
        manualSelectionRef.current = true;
        setActiveServerId("cloudrun", true);
        setActiveServerIdState("cloudrun");
        setTelemetry(res.telemetry);
        setModels(res.models);
        setWsConnected(false);
        setSwitchNotice("Google Cloud Run started, online & connected");
      } else {
        setCloudWakeError(
          res.state.reason || "Google Cloud Run startup ping did not succeed"
        );
      }
    } finally {
      setWakingCloud(false);
    }
  }, []);

  const handleSelectServer = useCallback(
    (id: ComputeServerId) => {
      if (id === "cloudrun") {
        if (activeServerId === "cloudrun" && isCloudAuthorized()) {
          return;
        }
        handleRequestCloudConfirm();
        return;
      }

      if (serverStates[id]?.status !== "online") {
        return;
      }

      manualSelectionRef.current = true;
      setPendingCloudConfirm(false);
      setCloudWakeError(null);
      setActiveServerId(id);
      setActiveServerIdState(id);
      setWsConnected(false);
      setTelemetry(null);
      resetCloudRunToStandby();
      setSwitchNotice(
        id === "ngrok"
          ? "Switched to NVIDIA GeForce RTX 3050 Ti (Free)"
          : "Switched to Local Workstation GPU (Free)"
      );
    },
    [activeServerId, handleRequestCloudConfirm, resetCloudRunToStandby, serverStates]
  );

  // Probe ONLY free GPU nodes (ngrok & localhost:8000); Cloud Run is NEVER pinged automatically
  useEffect(() => {
    let alive = true;
    let firstRun = true;

    const pollFreeNodes = () => {
      const isInitial = firstRun;
      firstRun = false;
      probeAllFreeGpuServers()
        .then((nextStates) => {
          if (!alive) return;
          applyFreeGpuProbeResults(nextStates, isInitial);
        })
        .catch(() => {
          if (alive && isInitial) {
            setInitialProbeDone(true);
          }
        });
    };

    pollFreeNodes();
    const timer = setInterval(pollFreeNodes, 20000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [applyFreeGpuProbeResults]);

  // Live telemetry & health ONLY for active free GPU nodes (`local` or `ngrok`) on active tabs.
  // Cloud Run receives ZERO idle telemetry WS or health polls after its confirmation wake-up ping!
  useEffect(() => {
    if (!initialProbeDone) return;
    if (activeTab === "home") return;
    if (!activeServerId || activeServerId === "cloudrun") return;

    let ws: WebSocket | null = null;
    let alive = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let wsHealthy = false;

    const loadHealth = () => {
      fetchHealth()
        .then((h) => {
          if (!alive) return;
          setTelemetry(h.telemetry);
          setModels(h.models);
        })
        .catch(() => {
          // Handled cleanly when backend is starting or temporarily unreachable
        });
    };

    loadHealth();

    const connect = () => {
      if (!alive) return;
      const wsBase = getWsBase();
      if (!wsBase) {
        setWsConnected(false);
        return;
      }
      ws = new WebSocket(`${wsBase}/ws/telemetry`);
      ws.onopen = () => {
        if (alive) {
          wsHealthy = true;
          setWsConnected(true);
        }
      };
      ws.onmessage = (evt) => {
        try {
          setTelemetry(JSON.parse(evt.data) as TelemetrySnapshot);
        } catch {
          // ignore malformed telemetry message
        }
      };
      ws.onclose = () => {
        if (!alive) return;
        wsHealthy = false;
        setWsConnected(false);
        retryTimer = setTimeout(connect, 3000);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };
    connect();

    const fallbackPoll = setInterval(() => {
      if (alive && !wsHealthy) {
        loadHealth();
      }
    }, 4500);

    return () => {
      alive = false;
      clearInterval(fallbackPoll);
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [activeServerId, activeTab, initialProbeDone]);

  return (
    <div className="flex min-h-screen flex-col">
      <TelemetryBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        telemetry={telemetry}
        wsConnected={wsConnected}
        activeServerId={activeServerId}
        serverStates={serverStates}
        onSelectServer={handleSelectServer}
        pendingCloudConfirm={pendingCloudConfirm}
        wakingCloud={wakingCloud}
        cloudWakeError={cloudWakeError}
        onConfirmCloudSwitch={handleConfirmCloudSwitch}
        onCancelCloudConfirm={handleCancelCloudConfirm}
        onRefreshServers={handleRefreshServers}
        probingServers={probingServers}
        switchNotice={switchNotice}
      />

      <main className="flex-1 pb-12">
        {activeTab === "home" && (
          <HomeOverview onNavigate={handleSelectTab} />
        )}

        {activeTab !== "home" && !activeServerId && (
          <div className="mx-auto mt-10 max-w-2xl px-6">
            <div className="rounded-3xl border border-white/[0.08] bg-[#11192c]/95 p-6 shadow-xl">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/12 text-amber-300">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-white">
                    Compute Engine Standby · Zero Cloud Cost
                  </h2>
                  <p className="text-xs leading-relaxed text-slate-300">
                    Neither{" "}
                    <span className="inline-flex items-center gap-1 font-medium text-[#9be12b]">
                      <NvidiaIcon className="h-3.5 w-3.5" />
                      NVIDIA GeForce RTX 3050 Ti
                    </span>{" "}
                    nor{" "}
                    <span className="inline-flex items-center gap-1 font-medium text-[#aecbfa]">
                      <WorkstationGpuIcon className="h-3.5 w-3.5" />
                      Local Workstation
                    </span>{" "}
                    is online right now. Google Cloud Run remains locked (₹12–₹17/dataset) until you confirm waking it.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleRefreshServers}
                  disabled={probingServers}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-white/[0.06] px-4 py-2 text-xs font-medium text-white transition hover:bg-white/[0.1] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${probingServers ? "animate-spin" : ""}`}
                  />
                  Retry GPU Check
                </button>

                <button
                  type="button"
                  onClick={handleRequestCloudConfirm}
                  disabled={wakingCloud}
                  className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-500/25 cursor-pointer disabled:opacity-60"
                >
                  <GoogleCloudIcon className="h-4 w-4" />
                  Wake Google Cloud Run (~₹12–₹17/req)...
                </button>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-white/[0.06] bg-[#0b111e] px-4 py-2.5 text-xs text-slate-400">
                <WorkstationGpuIcon className="h-4 w-4 shrink-0" />
                <span>
                  Run{" "}
                  <code className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[11px] text-[#aecbfa]">
                    .\start.ps1
                  </code>{" "}
                  locally or start the NVIDIA RTX 3050 Ti node to connect automatically with free CUDA.
                </span>
              </div>
            </div>
          </div>
        )}

        {activeTab === "studio" && activeServerId && (
          <FactoryStudio
            key={activeServerId}
            onPhysicsChange={setStudioPhysics}
          />
        )}
        {activeTab === "arena" && activeServerId && (
          <BenchmarkArena
            key={activeServerId}
            availableModels={models}
            studioPhysics={studioPhysics}
          />
        )}
        {activeTab === "analytics" && activeServerId && (
          <AnalyticsDashboard
            key={activeServerId}
            onNavigateArena={() => handleSelectTab("arena")}
          />
        )}
      </main>
    </div>
  );
}

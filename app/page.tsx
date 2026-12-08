"use client";

import React, { useCallback, useEffect, useState } from "react";
import { fetchHealth, getWsBase } from "@/lib/api";
import type { PhysicsParams, TelemetrySnapshot, VLMModelInfo } from "@/lib/types";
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
  const [endpointEpoch, setEndpointEpoch] = useState<number>(0);

  // Support deep links like /?tab=studio or /?tab=arena without synchronous effect state updates
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "studio" || t === "arena" || t === "analytics" || t === "home") {
      const id = window.requestAnimationFrame(() => setActiveTab(t));
      return () => window.cancelAnimationFrame(id);
    }
  }, []);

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

  const handleEndpointChanged = useCallback(() => {
    setWsConnected(false);
    setTelemetry(null);
    setEndpointEpoch((e) => e + 1);
  }, []);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let alive = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    fetchHealth()
      .then((h) => {
        if (!alive) return;
        setTelemetry(h.telemetry);
        setModels(h.models);
      })
      .catch(() => {
        // Handled cleanly when backend is cold or endpoint not yet set
      });

    const connect = () => {
      if (!alive) return;
      const wsBase = getWsBase();
      if (!wsBase) {
        setWsConnected(false);
        return;
      }
      ws = new WebSocket(`${wsBase}/ws/telemetry`);
      ws.onopen = () => {
        if (alive) setWsConnected(true);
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
        setWsConnected(false);
        retryTimer = setTimeout(connect, 2500);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };
    connect();

    return () => {
      alive = false;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [endpointEpoch]);

  return (
    <div className="flex min-h-screen flex-col">
      <TelemetryBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        telemetry={telemetry}
        wsConnected={wsConnected}
        onEndpointChanged={handleEndpointChanged}
      />

      <main className="flex-1 pb-12">
        {activeTab === "home" && (
          <HomeOverview onNavigate={handleSelectTab} />
        )}
        {activeTab === "studio" && (
          <FactoryStudio onPhysicsChange={setStudioPhysics} />
        )}
        {activeTab === "arena" && (
          <BenchmarkArena
            availableModels={models}
            studioPhysics={studioPhysics}
          />
        )}
        {activeTab === "analytics" && (
          <AnalyticsDashboard onNavigateArena={() => handleSelectTab("arena")} />
        )}
      </main>
    </div>
  );
}

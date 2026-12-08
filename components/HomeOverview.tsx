"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  FlaskConical,
  LineChart,
  Sparkles,
  Swords,
} from "lucide-react";
import type { ScreenTab } from "./TelemetryBar";

interface HomeOverviewProps {
  onNavigate: (tab: ScreenTab) => void;
}

type ShowcaseLayer = "clean" | "degraded" | "normals" | "glare";

const SHOWCASE_MODES: {
  id: ShowcaseLayer;
  label: string;
  src: string;
  badge: string;
}[] = [
  {
    id: "clean",
    label: "Clean",
    src: "/showcase/clean_baseline.jpg",
    badge: "Glare 8% • Tilt 2°",
  },
  {
    id: "degraded",
    label: "Glare+Crinkle",
    src: "/showcase/harsh_crinkle_tilt.jpg",
    badge: "Glare 82% • Crinkle 72% • Tilt 22°",
  },
  {
    id: "normals",
    label: "Normals",
    src: "/showcase/surface_normals.jpg",
    badge: "3D Surface Heightfield N(x,y)",
  },
  {
    id: "glare",
    label: "Glare Map",
    src: "/showcase/specular_glare.jpg",
    badge: "Blinn-Phong Glare Field",
  },
];

function InnodataNeuralMesh() {
  const clusterSpheres = [
    { cx: 88, cy: 86, r: 30, group: "a" },
    { cx: 268, cy: 158, r: 34, group: "b" },
    { cx: 74, cy: 248, r: 31, group: "b" },
    { cx: 218, cy: 298, r: 24, group: "a" },
    { cx: 58, cy: 382, r: 22, group: "a" },
    { cx: 274, cy: 404, r: 30, group: "b" },
  ];

  // Horizontal spreading lattice & luminous dots fanning left -> center -> right
  const spreadNodes = [
    { cx: 365, cy: 96, r: 14, tone: "sky", delay: "0s" },
    { cx: 432, cy: 242, r: 10, tone: "amber", delay: "0.6s" },
    { cx: 495, cy: 385, r: 13, tone: "sky", delay: "1.2s" },
    { cx: 560, cy: 142, r: 9, tone: "sky", delay: "0.4s" },
    { cx: 645, cy: 62, r: 11, tone: "amber", delay: "1.5s" },
    { cx: 720, cy: 325, r: 12, tone: "sky", delay: "0.9s" },
    { cx: 810, cy: 112, r: 15, tone: "sky", delay: "0.2s" },
    { cx: 875, cy: 412, r: 10, tone: "amber", delay: "1.8s" },
    { cx: 955, cy: 225, r: 11, tone: "sky", delay: "0.7s" },
    { cx: 1030, cy: 78, r: 9, tone: "amber", delay: "1.1s" },
    { cx: 1110, cy: 355, r: 13, tone: "sky", delay: "0.3s" },
    { cx: 1185, cy: 148, r: 10, tone: "amber", delay: "1.4s" },
    { cx: 1265, cy: 285, r: 14, tone: "sky", delay: "0.8s" },
    { cx: 1355, cy: 92, r: 11, tone: "amber", delay: "1.6s" },
    { cx: 1385, cy: 398, r: 9, tone: "sky", delay: "0.5s" },
  ];

  const scatterDots = [
    { x: 325, y: 42, r: 3.5, fill: "#38bdf8", delay: "0.1s" },
    { x: 390, y: 175, r: 2.5, fill: "#e2e8f0", delay: "0.7s" },
    { x: 465, y: 68, r: 4, fill: "#fb923c", delay: "1.1s" },
    { x: 525, y: 295, r: 3, fill: "#38bdf8", delay: "0.4s" },
    { x: 605, y: 215, r: 2.5, fill: "#bae6fd", delay: "1.7s" },
    { x: 675, y: 428, r: 4, fill: "#38bdf8", delay: "0.9s" },
    { x: 755, y: 178, r: 3, fill: "#fb923c", delay: "1.3s" },
    { x: 845, y: 48, r: 3.5, fill: "#7dd3fc", delay: "0.5s" },
    { x: 915, y: 312, r: 2.5, fill: "#e2e8f0", delay: "1.9s" },
    { x: 995, y: 155, r: 4, fill: "#fb923c", delay: "0.3s" },
    { x: 1065, y: 432, r: 3, fill: "#38bdf8", delay: "1.5s" },
    { x: 1145, y: 54, r: 3.5, fill: "#fdba74", delay: "0.8s" },
    { x: 1225, y: 215, r: 2.5, fill: "#7dd3fc", delay: "1.2s" },
    { x: 1310, y: 365, r: 4, fill: "#fb923c", delay: "0.6s" },
    { x: 1335, y: 185, r: 3, fill: "#38bdf8", delay: "1.4s" },
    { x: 1410, y: 245, r: 3.5, fill: "#fdba74", delay: "0.2s" },
  ];

  const spreadEdges: [number, number, number, number, boolean][] = [
    [268, 158, 365, 96, true],
    [268, 158, 432, 242, false],
    [218, 298, 432, 242, true],
    [274, 404, 495, 385, false],
    [365, 96, 560, 142, true],
    [365, 96, 645, 62, false],
    [432, 242, 560, 142, false],
    [432, 242, 720, 325, true],
    [495, 385, 720, 325, false],
    [560, 142, 810, 112, true],
    [645, 62, 810, 112, false],
    [720, 325, 955, 225, true],
    [720, 325, 875, 412, false],
    [810, 112, 955, 225, false],
    [810, 112, 1030, 78, true],
    [875, 412, 1110, 355, false],
    [955, 225, 1185, 148, true],
    [955, 225, 1110, 355, false],
    [1030, 78, 1185, 148, false],
    [1185, 148, 1355, 92, true],
    [1185, 148, 1265, 285, false],
    [1110, 355, 1265, 285, true],
    [1265, 285, 1355, 92, false],
    [1265, 285, 1385, 398, false],
  ];

  return (
    <svg
      viewBox="0 0 1440 470"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="sphereCore" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="28%" stopColor="#38bdf8" />
          <stop offset="68%" stopColor="#0369a1" />
          <stop offset="100%" stopColor="#021127" />
        </radialGradient>
        <radialGradient id="amberNode" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffedd5" />
          <stop offset="35%" stopColor="#fb923c" />
          <stop offset="80%" stopColor="#c2410c" />
          <stop offset="100%" stopColor="#051329" />
        </radialGradient>
        <radialGradient id="sphereRim" cx="80%" cy="75%" r="55%">
          <stop offset="0%" stopColor="#fb923c" stopOpacity="0.92" />
          <stop offset="45%" stopColor="#f97316" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#021127" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="strutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.9" />
          <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.68" />
          <stop offset="100%" stopColor="#0284c7" stopOpacity="0.35" />
        </linearGradient>
        <linearGradient id="horizontalFilament" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
          <stop offset="50%" stopColor="#7dd3fc" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#fb923c" stopOpacity="0.28" />
        </linearGradient>
        <filter id="nodeGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="7" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Horizontally spreading subtle network filaments + animated data pulses */}
      <g>
        {spreadEdges.map(([x1, y1, x2, y2, fastPulse], i) => (
          <g key={i}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="url(#horizontalFilament)"
              strokeWidth="1.6"
            />
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={i % 3 === 0 ? "#fb923c" : "#38bdf8"}
              strokeWidth="2"
              strokeLinecap="round"
              opacity="0.65"
              className={fastPulse ? "animate-signal-stream" : "animate-signal-stream-slow"}
            />
          </g>
        ))}
      </g>

      {/* Horizontal drifting lattice nodes across left, center, and right */}
      <g className="animate-drift-x">
        {spreadNodes.map((n, i) => (
          <g
            key={i}
            style={{ animationDelay: n.delay }}
            className="animate-node-pulse"
          >
            <circle
              cx={n.cx}
              cy={n.cy}
              r={n.r}
              fill={n.tone === "amber" ? "url(#amberNode)" : "url(#sphereCore)"}
              opacity={n.cx > 850 ? 0.52 : 0.72}
            />
            <circle
              cx={n.cx}
              cy={n.cy}
              r={n.r + 5}
              fill="none"
              stroke={n.tone === "amber" ? "#fb923c" : "#38bdf8"}
              strokeWidth="1"
              opacity="0.32"
            />
          </g>
        ))}
      </g>

      {/* Fine ambient horizon dots shimmering left to right */}
      <g className="animate-drift-x-rev">
        {scatterDots.map((d, i) => (
          <circle
            key={i}
            cx={d.x}
            cy={d.y}
            r={d.r}
            fill={d.fill}
            style={{ animationDelay: d.delay }}
            className="animate-node-pulse"
          />
        ))}
      </g>

      {/* Left-anchor 3D metallic Innodata sphere cluster */}
      <g className="animate-float-slow">
        <g stroke="url(#strutGrad)" strokeWidth="5.5" strokeLinecap="round" opacity="0.82">
          <line x1="88" y1="86" x2="268" y2="158" />
          <line x1="88" y1="86" x2="74" y2="248" />
          <line x1="88" y1="86" x2="218" y2="298" />
          <line x1="268" y1="158" x2="218" y2="298" />
          <line x1="268" y1="158" x2="74" y2="248" />
          <line x1="268" y1="158" x2="274" y2="404" />
          <line x1="74" y1="248" x2="274" y2="404" />
          <line x1="74" y1="248" x2="58" y2="382" />
          <line x1="218" y1="298" x2="274" y2="404" />
          <line x1="218" y1="298" x2="58" y2="382" />
          <line x1="58" y1="382" x2="274" y2="404" />
        </g>

        {clusterSpheres.map((n, idx) => (
          <g
            key={idx}
            filter="url(#nodeGlow)"
            className={n.group === "a" ? "animate-drift-x" : "animate-drift-x-rev"}
          >
            <circle cx={n.cx} cy={n.cy} r={n.r} fill="url(#sphereCore)" />
            <circle cx={n.cx} cy={n.cy} r={n.r} fill="url(#sphereRim)" />
            <ellipse
              cx={n.cx - n.r * 0.32}
              cy={n.cy - n.r * 0.34}
              rx={n.r * 0.24}
              ry={n.r * 0.14}
              fill="#ffffff"
              opacity="0.82"
            />
          </g>
        ))}
      </g>
    </svg>
  );
}

export function HomeOverview({ onNavigate }: HomeOverviewProps) {
  const [layer, setLayer] = useState<ShowcaseLayer>("degraded");
  const activeMode = SHOWCASE_MODES.find((m) => m.id === layer) || SHOWCASE_MODES[1];

  return (
    <div className="mx-auto flex max-w-[1520px] flex-col gap-7 px-4 py-8">
      {/* 3-ZONE HERO: Full-width animated horizontal neural dots behind Left Space | Center Preview | Right Headline */}
      <section className="relative min-h-[465px] overflow-hidden rounded-3xl border border-sky-800/55 bg-gradient-to-br from-[#020917] via-[#051a3b] to-[#0b2750] p-6 shadow-[0_28px_90px_rgba(2,8,20,0.75)] lg:px-8 lg:py-10">
        {/* Subtle ambient cyan aura on left + warm orange glow on right */}
        <div
          className="pointer-events-none absolute -left-24 top-1/2 h-[420px] w-[420px] -translate-y-1/2 rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(14,165,233,0.22) 0%, rgba(2,132,199,0.08) 50%, rgba(2,8,20,0) 76%)",
          }}
        />
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full blur-3xl"
          style={{
            background:
              "radial-gradient(circle, rgba(249,115,22,0.22) 0%, rgba(234,88,12,0.08) 45%, rgba(2,8,20,0) 76%)",
          }}
        />

        {/* Animated horizontally-spreading neural lattice & dots backdrop */}
        <InnodataNeuralMesh />

        {/* Smooth horizontal dark fade gradient behind center/right so typography stands out clearly */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(2,8,20,0) 0%, rgba(2,8,20,0.08) 38%, rgba(2,8,20,0.72) 64%, rgba(2,8,20,0.92) 100%)",
          }}
        />

        <div className="relative z-10 grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-7">
          {/* 1. LEFT: Open visual window showcasing the main 3D neural graphics clearly */}
          <div className="hidden lg:col-span-3 lg:block lg:min-h-[370px]" />

          {/* 2. CENTER: Larger Crisp Shader Preview Image Card */}
          <div className="flex justify-center lg:col-span-4">
            <div className="w-full max-w-[440px] rounded-2xl border border-sky-600/50 bg-[#030d20]/88 p-3.5 shadow-[0_22px_60px_rgba(2,6,23,0.82)] backdrop-blur-xl">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                  <span className="font-display text-xs font-bold tracking-wide text-slate-100">
                    PROCEDURAL SHADER ENGINE
                  </span>
                </div>
                <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  Verifiable Truth
                </span>
              </div>

              <div className="mb-2.5 grid grid-cols-4 gap-1">
                {SHOWCASE_MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setLayer(m.id)}
                    className={`rounded-md px-1.5 py-1 text-[10.5px] font-semibold transition cursor-pointer ${
                      layer === m.id
                        ? "bg-gradient-to-r from-sky-500 to-blue-600 text-white shadow-sm"
                        : "border border-slate-800 bg-slate-900/80 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <img
                  src={activeMode.src}
                  alt={activeMode.label}
                  className="aspect-[3/2] w-full object-cover"
                />
                <div className="absolute bottom-2 left-2 rounded-md border border-sky-500/40 bg-[#020814]/88 px-2 py-0.5 font-mono text-[10px] text-sky-200 backdrop-blur">
                  {activeMode.badge}
                </div>
              </div>
            </div>
          </div>

          {/* 3. RIGHT: Shifted Clean Headline, Subtitle & CTAs */}
          <div className="flex flex-col gap-5 lg:col-span-5 lg:pl-4">
            <div className="inline-flex w-fit flex-wrap items-center gap-3 rounded-full border border-sky-400/30 bg-[#041229]/85 px-4 py-1.5 backdrop-blur-md">
              <span className="inline-flex items-center gap-2 font-display text-sm font-bold tracking-tight text-white">
                <span className="grid grid-cols-3 gap-[2px]">
                  {Array.from({ length: 9 }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-1.5 rounded-[1px] ${
                        i % 2 === 0 ? "bg-sky-400" : "bg-blue-500"
                      }`}
                    />
                  ))}
                </span>
                Innodata
              </span>
              <span className="h-4 w-px bg-slate-600" />
              <span className="font-mono text-xs font-extrabold tracking-widest text-white">
                H2S
              </span>
              <span className="h-4 w-px bg-slate-700" />
              <span className="text-[11px] font-semibold uppercase tracking-wider text-orange-300">
                Track 2 • ADROIT SDVC
              </span>
            </div>

            <h1 className="font-display text-3xl font-bold leading-[1.1] tracking-tight text-white sm:text-4xl xl:text-[44px]">
              Build the{" "}
              <span className="bg-gradient-to-r from-orange-400 via-amber-300 to-orange-500 bg-clip-text text-transparent">
                engines
              </span>{" "}
              that benchmark the{" "}
              <span className="bg-gradient-to-r from-orange-400 to-amber-300 bg-clip-text text-transparent">
                future of Vision AI.
              </span>
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-slate-300/95 sm:text-[15px]">
              <strong className="font-semibold text-white">PhaguSynth</strong> synthesizes
              physics-accurate pharmaceutical packaging strips with real-time foil glare, crinkle
              heightfields, and exact warped bounding boxes to stress-test frontier VLMs.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("studio")}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500 px-4 py-2.5 font-display text-sm font-bold text-slate-950 shadow-[0_10px_28px_rgba(249,115,22,0.32)] hover:brightness-110 transition cursor-pointer"
              >
                <FlaskConical className="h-4 w-4" />
                Launch Live Studio
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate("arena")}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-4 py-2.5 font-display text-sm font-semibold text-sky-100 hover:bg-sky-500/25 transition cursor-pointer"
              >
                <Swords className="h-4 w-4 text-sky-300" />
                Adversarial Arena
              </button>

              <button
                type="button"
                onClick={() => onNavigate("analytics")}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-4 py-2.5 font-display text-sm font-semibold text-slate-200 hover:border-orange-400/50 hover:text-white transition cursor-pointer"
              >
                <LineChart className="h-4 w-4 text-orange-300" />
                Analytics
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* THREE SIMPLE WORKSPACE ENTRY CARDS */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            tab: "studio" as ScreenTab,
            title: "Live Factory Studio",
            icon: <FlaskConical className="h-5 w-5 text-sky-300" />,
            desc: "Dial in specular glare, foil creases, camera tilt, and export deterministic ZIP & JSONL datasets.",
          },
          {
            tab: "arena" as ScreenTab,
            title: "Adversarial VLM Arena",
            icon: <Swords className="h-5 w-5 text-orange-300" />,
            desc: "Evaluate Gemini, GPT-4o, Claude, and Qwen side-by-side on uncontaminated blister strips.",
          },
          {
            tab: "analytics" as ScreenTab,
            title: "Failure Analytics",
            icon: <LineChart className="h-5 w-5 text-emerald-300" />,
            desc: "Explore accuracy decay curves, error matrices, and inspectable failure cases.",
          },
        ].map((card) => (
          <button
            key={card.tab}
            type="button"
            onClick={() => onNavigate(card.tab)}
            className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-[#051228]/75 p-5 text-left shadow-lg hover:border-sky-500/50 transition cursor-pointer group"
          >
            <div>
              <div className="mb-3 flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700/80 bg-slate-900/90">
                  {card.icon}
                </div>
                <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-orange-300 transition" />
              </div>
              <h2 className="font-display text-base font-bold text-white">{card.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}

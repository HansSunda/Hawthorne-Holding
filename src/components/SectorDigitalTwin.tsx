"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Maximize2,
} from "lucide-react";
import type { BrandTheme } from "@/lib/brandThemes";
import type { LiveEventRow, StockHealthItem } from "@/lib/brandQueries";
import type { SectorType } from "@/lib/types";

export interface ManualOrderVisual {
  id: number;
  label: string;
  actor: string;
  detail: string;
  amount: number;
}

interface SectorDigitalTwinProps {
  slug: string;
  brandName: string;
  subSector: string;
  sector: SectorType;
  simDay: number;
  simDate: string;
  isRunning: boolean;
  theme: BrandTheme;
  events: LiveEventRow[];
  stockItems: StockHealthItem[];
  manualOrderSignal?: ManualOrderVisual | null;
  compact?: boolean;
  externalPlaying?: boolean;
  externalSpeed?: 1 | 2;
  externalReplayVersion?: number;
  onExpandSpotlight?: () => void;
}

interface StreamLogEntry {
  key: string;
  time: string;
  text: string;
  tone: "ok" | "promo" | "warn";
}

interface CanvasAgent {
  id: string;
  name: string;
  tag: string;
  shirt: string;
  hair: string;
  tagBg: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  stage: "entering" | "serving" | "dwelling" | "exiting";
  timer: number;
  amount: number;
  detail: string;
  dotColor: string;
  done?: boolean;
}

interface CanvasStaff {
  name: string;
  role: string;
  x: number;
  y: number;
  homeX: number;
  targetX: number;
  shirt: string;
  hair: string;
  busyTicks: number;
}

interface CanvasBubble {
  x: number;
  y: number;
  text: string;
  color: string;
  bg: string;
  life: number;
}

const LOGICAL_W = 960;
const LOGICAL_H = 540;

const FLOOR_STATIONS: Record<
  SectorType,
  Array<{ x: number; y: number; label: string }>
> = {
  coffee: [
    { x: 162, y: 292, label: "Table 1" },
    { x: 420, y: 292, label: "Table 2" },
    { x: 162, y: 406, label: "Table 3" },
    { x: 420, y: 406, label: "Table 4" },
  ],
  restaurant: [
    { x: 162, y: 292, label: "Booth 1" },
    { x: 420, y: 292, label: "Booth 2" },
    { x: 162, y: 406, label: "Dining 3" },
    { x: 420, y: 406, label: "Dining 4" },
  ],
  clothing: [
    { x: 155, y: 270, label: "Rack S/M" },
    { x: 425, y: 270, label: "Rack L/XL" },
    { x: 160, y: 408, label: "Studio A" },
    { x: 425, y: 408, label: "Fitting" },
  ],
  logistics: [
    { x: 155, y: 280, label: "Coffee Bay" },
    { x: 425, y: 280, label: "Dining Bay" },
    { x: 155, y: 408, label: "Apparel Bay" },
    { x: 425, y: 408, label: "3PL Lane" },
  ],
  banking: [
    { x: 155, y: 286, label: "Prime Desk" },
    { x: 425, y: 286, label: "Standard Desk" },
    { x: 155, y: 408, label: "Subprime Audit" },
    { x: 425, y: 408, label: "Group MDR Hub" },
  ],
  real_estate: [
    { x: 155, y: 286, label: "Leasing Desk" },
    { x: 425, y: 286, label: "Tower Ops" },
    { x: 155, y: 408, label: "Dev Studio" },
    { x: 425, y: 408, label: "Asset Vault" },
  ],
};

const SEGMENT_COLORS: Record<string, { shirt: string; tagBg: string }> = {
  loyal: { shirt: "#2563EB", tagBg: "#1E40AF" },
  commuter: { shirt: "#0F766E", tagBg: "#115E59" },
  craft_enthusiast: { shirt: "#7C3AED", tagBg: "#5B21B6" },
  premium_lounge: { shirt: "#8C5E24", tagBg: "#6B4517" },
  family_diner: { shirt: "#059669", tagBg: "#047857" },
  style_minimalist: { shirt: "#475569", tagBg: "#334155" },
  drop_collector: { shirt: "#1E3A8A", tagBg: "#172554" },
  sme_owner: { shirt: "#1B3B5A", tagBg: "#0F263D" },
  at_risk: { shirt: "#DC2626", tagBg: "#991B1B" },
  manual_web: { shirt: "#B45F24", tagBg: "#7C2D12" },
};

const HAIR_PALETTE = ["#29201B", "#4A2C2A", "#6D4C3D", "#1E293B", "#7C4D2B"];

function shortLabel(text: string): string {
  const clean = text.trim();
  if (!clean) return "Guest";
  const first = clean.split(/[\s@]/)[0];
  return first.length > 10 ? first.slice(0, 10) : first;
}

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

export function SectorDigitalTwin({
  slug,
  brandName,
  subSector,
  sector,
  simDay,
  simDate,
  isRunning,
  theme,
  events,
  stockItems,
  manualOrderSignal,
  compact = false,
  externalPlaying,
  externalSpeed,
  externalReplayVersion,
  onExpandSpotlight,
}: SectorDigitalTwinProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [replayVersion, setReplayVersion] = useState(0);
  const [playedCount, setPlayedCount] = useState(0);
  const [streamLog, setStreamLog] = useState<StreamLogEntry[]>([]);
  const [latestEventText, setLatestEventText] = useState<string>("");
  const [inspectorText, setInspectorText] = useState<string>(
    `Click any agent, desk, or status bar below to inspect ${brandName} Day ${simDay} activity`
  );

  const effectivePlaying = externalPlaying ?? isPlaying;
  const effectiveSpeed = externalSpeed ?? speedMult;
  const effectiveReplay = replayVersion + (externalReplayVersion ?? 0);

  const isPlayingRef = useRef(effectivePlaying);
  isPlayingRef.current = effectivePlaying;
  const speedRef = useRef(effectiveSpeed);
  speedRef.current = effectiveSpeed;
  const compactRef = useRef(compact);
  compactRef.current = compact;
  const isVisibleRef = useRef(true);
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const sectorRef = useRef(sector);
  sectorRef.current = sector;
  const stockRef = useRef(stockItems);
  stockRef.current = stockItems;
  const simDayRef = useRef(simDay);
  simDayRef.current = simDay;
  const brandMetaRef = useRef({ brandName, subSector });
  brandMetaRef.current = { brandName, subSector };

  const orderedEvents = useMemo(
    () => [...events].reverse(),
    [events]
  );
  const timelineRef = useRef<LiveEventRow[]>(orderedEvents);
  timelineRef.current = orderedEvents;

  const sceneRef = useRef<{
    tick: number;
    cursor: number;
    nextSpawnTick: number;
    lastManualId: number | null;
    agents: CanvasAgent[];
    bubbles: CanvasBubble[];
    staff: CanvasStaff[];
  }>({
    tick: 0,
    cursor: 0,
    nextSpawnTick: 10,
    lastManualId: null,
    agents: [],
    bubbles: [],
    staff: [
      {
        name: sector === "banking" ? "Clara" : sector === "logistics" ? "Dispatch" : sector === "real_estate" ? "Julian" : "Ari",
        role: sector === "banking" ? "Credit Officer" : sector === "logistics" ? "Lead Router" : sector === "real_estate" ? "Asset Director" : "Lead Operator",
        x: 215,
        y: 132,
        homeX: 215,
        targetX: 215,
        shirt: theme.accent,
        hair: "#29201B",
        busyTicks: 0,
      },
      {
        name: sector === "banking" ? "Arthur" : sector === "clothing" ? "Nadia" : "Maya",
        role: sector === "banking" ? "Treasury Desk" : sector === "clothing" ? "Stylist" : "Fulfillment",
        x: 470,
        y: 132,
        homeX: 470,
        targetX: 470,
        shirt: theme.counterMain,
        hair: "#4A2C2A",
        busyTicks: 0,
      },
    ],
  });

  function spawnAgent(ev: LiveEventRow, timeText: string, isManual = false) {
    const sc = sceneRef.current;
    const stations = FLOOR_STATIONS[sectorRef.current];
    const stationIdx = Math.abs(ev.id) % stations.length;
    const station = stations[stationIdx];
    const style = isManual
      ? SEGMENT_COLORS.manual_web
      : SEGMENT_COLORS[ev.segment] ?? SEGMENT_COLORS.loyal;

    const actorName = shortLabel(ev.actor);
    sc.agents.push({
      id: `${ev.id}-${sc.tick}`,
      name: actorName,
      tag: ev.label,
      shirt: style.shirt,
      hair: HAIR_PALETTE[Math.abs(ev.id) % HAIR_PALETTE.length],
      tagBg: style.tagBg,
      x: 560 + (stationIdx % 2) * 45,
      y: 515,
      targetX: 250 + (stationIdx % 3) * 85,
      targetY: 205,
      stage: "entering",
      timer: 55,
      amount: ev.amount,
      detail: ev.detail,
      dotColor: ev.is_alert ? "#EF4444" : ev.discount > 0 ? "#FACC15" : "#22C55E",
    });

    if (sc.agents.length > 14) {
      sc.agents.shift();
    }

    // Wake up staff
    const staffIdx = stationIdx % sc.staff.length;
    const st = sc.staff[staffIdx];
    if (st) {
      st.targetX = Math.max(150, Math.min(540, 230 + stationIdx * 75));
      st.busyTicks = 55;
    }

    const prefix = ev.is_alert ? "⚠ " : "+";
    sc.bubbles.push({
      x: 250 + (stationIdx % 3) * 85,
      y: 162,
      text: `${prefix}${fmtUsd(ev.amount)}`,
      color: ev.is_alert ? "#991B1B" : "#166534",
      bg: ev.is_alert ? "#FEE2E2" : "#DCFCE7",
      life: 95,
    });

    setLatestEventText(`${timeText} · ${ev.label} · ${ev.detail} · ${fmtUsd(ev.amount)}`);
    setStreamLog((prev) => {
      const next: StreamLogEntry[] = [
        {
          key: `${ev.id}-${timeText}`,
          time: timeText,
          text: `${ev.label} · ${ev.detail} · ${fmtUsd(ev.amount)}`,
          tone: ev.is_alert ? "warn" : ev.discount > 0 ? "promo" : "ok",
        },
        ...prev,
      ];
      return next.slice(0, 12);
    });
  }

  // Pause offscreen compact canvases to keep multi-twin wall silky smooth
  useEffect(() => {
    if (!compact || !containerRef.current || typeof IntersectionObserver === "undefined") {
      isVisibleRef.current = true;
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          isVisibleRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [compact]);

  // Reset timeline on slug/day/replay
  useEffect(() => {
    const sc = sceneRef.current;
    sc.agents = [];
    sc.bubbles = [];
    sc.cursor = 0;
    sc.nextSpawnTick = 8;
    sc.staff = [
      {
        name: sector === "banking" ? "Clara" : sector === "logistics" ? "Dispatch" : sector === "real_estate" ? "Julian" : "Ari",
        role: sector === "banking" ? "Credit Officer" : sector === "logistics" ? "Lead Router" : sector === "real_estate" ? "Asset Director" : "Lead Operator",
        x: 215,
        y: 132,
        homeX: 215,
        targetX: 215,
        shirt: theme.accent,
        hair: "#29201B",
        busyTicks: 0,
      },
      {
        name: sector === "banking" ? "Arthur" : sector === "clothing" ? "Nadia" : "Maya",
        role: sector === "banking" ? "Treasury Desk" : sector === "clothing" ? "Stylist" : "Fulfillment",
        x: 470,
        y: 132,
        homeX: 470,
        targetX: 470,
        shirt: theme.counterMain,
        hair: "#4A2C2A",
        busyTicks: 0,
      },
    ];
    setPlayedCount(0);
    setStreamLog([]);
    setLatestEventText("");
    setInspectorText(
      `Click any character, desk, or stock meter below to inspect ${brandName} Day ${simDay}`
    );

    // Pre-populate 3 active agents cleanly spaced across stations
    const stations = FLOOR_STATIONS[sector];
    timelineRef.current.slice(0, 3).forEach((ev, idx) => {
      const st = stations[idx % stations.length];
      const seg = SEGMENT_COLORS[ev.segment] ?? SEGMENT_COLORS.loyal;
      sc.agents.push({
        id: `init-${ev.id}`,
        name: shortLabel(ev.actor),
        tag: ev.label,
        shirt: seg.shirt,
        hair: HAIR_PALETTE[idx % HAIR_PALETTE.length],
        tagBg: seg.tagBg,
        x: st.x,
        y: st.y,
        targetX: st.x,
        targetY: st.y,
        stage: "dwelling",
        timer: 140 + idx * 55,
        amount: ev.amount,
        detail: ev.detail,
        dotColor: ev.is_alert ? "#EF4444" : "#22C55E",
      });
    });
  }, [slug, simDay, effectiveReplay, sector, theme.accent, theme.counterMain, brandName]);

  // Immediate spawn on storefront checkout
  useEffect(() => {
    if (!manualOrderSignal) return;
    const sc = sceneRef.current;
    if (sc.lastManualId === manualOrderSignal.id) return;
    sc.lastManualId = manualOrderSignal.id;

    spawnAgent(
      {
        id: manualOrderSignal.id,
        sim_day: simDayRef.current,
        hour: new Date().getHours(),
        label: manualOrderSignal.label,
        actor: manualOrderSignal.actor,
        segment: "manual_web",
        detail: manualOrderSignal.detail,
        amount: manualOrderSignal.amount,
        discount: 0,
        rating: 5.0,
        is_alert: false,
      },
      "NOW",
      true
    );
  }, [manualOrderSignal]);

  // 60fps Retina Canvas Animation Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const syncDpr = () => {
      const maxDpr = compactRef.current ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const w = Math.round(LOGICAL_W * dpr);
      const h = Math.round(LOGICAL_H * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = true;
    };
    syncDpr();
    window.addEventListener("resize", syncDpr);

    const fillRoundRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      fill: string,
      stroke?: string
    ) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const drawCharacter = (
      cx: number,
      cy: number,
      opts: {
        name: string;
        shirt: string;
        hair: string;
        tagBg: string;
        dotColor: string;
        walking: boolean;
        apron?: boolean;
        tick: number;
      }
    ) => {
      const x = Math.round(cx);
      const y = Math.round(cy);
      const bob = opts.walking ? Math.round(Math.sin(opts.tick * 0.25) * 1.5) : 0;

      // Ground shadow
      ctx.fillStyle = "rgba(28, 23, 20, 0.14)";
      ctx.beginPath();
      ctx.ellipse(x, y + 18, 12, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Legs
      const legStride = opts.walking ? Math.sin(opts.tick * 0.35) * 2.5 : 0;
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(x - 6, y + 8 + legStride * 0.4, 5, 9);
      ctx.fillRect(x + 1, y + 8 - legStride * 0.4, 5, 9);

      // Torso
      fillRoundRect(x - 10, y - 5 + bob, 20, 15, 4, opts.shirt, "#1C1714");
      if (opts.apron) {
        fillRoundRect(x - 7, y - 2 + bob, 14, 12, 2, "#FAF7F2");
      }

      // Head + hair
      fillRoundRect(x - 8, y - 21 + bob, 16, 15, 5, "#F3C9A5", "#1C1714");
      ctx.fillStyle = opts.hair;
      ctx.beginPath();
      ctx.roundRect(x - 9, y - 23 + bob, 18, 7, [5, 5, 1, 1]);
      ctx.fill();

      // Eyes
      ctx.fillStyle = "#1C1714";
      ctx.fillRect(x - 4, y - 14 + bob, 2, 2.5);
      ctx.fillRect(x + 2, y - 14 + bob, 2, 2.5);

      // Name pill above head
      ctx.font = "600 10.5px ui-sans-serif, system-ui, sans-serif";
      const tw = ctx.measureText(opts.name).width;
      const pw = Math.ceil(tw + 20);
      const px = Math.max(8, Math.min(LOGICAL_W - pw - 8, Math.round(x - pw / 2)));
      const py = Math.max(58, y - 42 + bob);

      fillRoundRect(px, py, pw, 16, 4, opts.tagBg);
      ctx.fillStyle = opts.dotColor;
      ctx.beginPath();
      ctx.arc(px + 7, py + 8, 2.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textBaseline = "middle";
      ctx.fillText(opts.name, px + 13, py + 8.5);
      ctx.textBaseline = "alphabetic";
    };

    const stepSimulation = () => {
      const sc = sceneRef.current;
      const iterations = isPlayingRef.current ? speedRef.current : 0;

      for (let it = 0; it < iterations; it++) {
        sc.tick++;
        const eventsArr = timelineRef.current;
        if (eventsArr.length > 0 && sc.tick >= sc.nextSpawnTick) {
          const ev = eventsArr[sc.cursor % eventsArr.length];
          const hh = String(ev.hour).padStart(2, "0");
          const mm = String((ev.id * 7) % 60).padStart(2, "0");
          spawnAgent(ev, `${hh}:${mm}`);
          sc.cursor++;
          setPlayedCount(Math.min(eventsArr.length, sc.cursor));
          sc.nextSpawnTick = sc.tick + (sc.cursor >= eventsArr.length ? 95 : 52);
        }

        // Move staff
        for (const s of sc.staff) {
          if (Math.abs(s.targetX - s.x) > 1.2) {
            s.x += (s.targetX - s.x) * 0.14;
          }
          if (s.busyTicks > 0) {
            s.busyTicks--;
            if (s.busyTicks === 0) s.targetX = s.homeX;
          }
        }

        // Move agents
        const stations = FLOOR_STATIONS[sectorRef.current];
        for (let i = 0; i < sc.agents.length; i++) {
          const a = sc.agents[i];
          const dx = a.targetX - a.x;
          const dy = a.targetY - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            a.x += (dx / dist) * 2.6;
            a.y += (dy / dist) * 2.6;
          } else {
            if (a.stage === "entering") {
              a.stage = "serving";
              a.timer = 28;
            } else if (a.stage === "serving") {
              a.timer--;
              if (a.timer <= 0) {
                const st = stations[i % stations.length];
                a.stage = "dwelling";
                a.targetX = st.x;
                a.targetY = st.y;
                a.timer = 120;
              }
            } else if (a.stage === "dwelling") {
              a.timer--;
              if (a.timer <= 0) {
                a.stage = "exiting";
                a.targetX = 590;
                a.targetY = 525;
              }
            } else if (a.stage === "exiting") {
              a.done = true;
            }
          }
        }
        sc.agents = sc.agents.filter((a) => !a.done);

        for (const b of sc.bubbles) {
          b.y -= 0.45;
          b.life--;
        }
        sc.bubbles = sc.bubbles.filter((b) => b.life > 0);
      }
    };

    const drawScene = () => {
      const t = themeRef.current;
      const curSector = sectorRef.current;
      const sc = sceneRef.current;

      // 1. Checkered architectural floor
      const tile = 40;
      for (let y = 0; y < LOGICAL_H; y += tile) {
        for (let x = 0; x < LOGICAL_W; x += tile) {
          ctx.fillStyle = ((x / tile + y / tile) | 0) % 2 === 0 ? t.floorA : t.floorB;
          ctx.fillRect(x, y, tile, tile);
        }
      }

      // 2. Top wall band & dark brand signboard
      ctx.fillStyle = t.wallDark;
      ctx.fillRect(0, 0, LOGICAL_W, 74);

      fillRoundRect(
        280,
        14,
        290,
        46,
        6,
        "#18120E",
        t.accent
      );
      ctx.textAlign = "center";
      ctx.fillStyle = "#F7F4EE";
      ctx.font = "700 13px ui-serif, Georgia, serif";
      ctx.fillText(brandMetaRef.current.brandName.toUpperCase(), 425, 34);
      ctx.fillStyle = t.border;
      ctx.font = "600 9.5px ui-monospace, monospace";
      ctx.fillText(brandMetaRef.current.subSector.toUpperCase(), 425, 50);
      ctx.textAlign = "left";

      // 3. Main service / operation counter
      fillRoundRect(82, 128, 520, 44, 6, t.counterMain, "#1C1714");
      fillRoundRect(94, 134, 496, 14, 3, "rgba(255,255,255,0.16)");

      // Sector props on counter
      fillRoundRect(118, 95, 76, 36, 4, "#334155", "#1C1714");
      fillRoundRect(390, 95, 96, 36, 4, "#E2E8F0", "#1C1714");
      ctx.fillStyle = t.accent;
      ctx.fillRect(402, 102, 72, 14);

      // 4. Floor Stations (Tables / Racks / Dispatch Bays / Credit Desks)
      const stations = FLOOR_STATIONS[curSector];
      for (const st of stations) {
        fillRoundRect(st.x - 42, st.y - 22, 84, 44, 6, "#FFFFFFE6", t.border);
        ctx.fillStyle = t.counterMain;
        ctx.fillRect(st.x - 36, st.y - 16, 72, 8);
        ctx.font = "600 10px ui-monospace, monospace";
        ctx.fillStyle = t.muted;
        ctx.textAlign = "center";
        ctx.fillText(st.label.toUpperCase(), st.x, st.y + 12);
        ctx.textAlign = "left";
      }

      // 5. Right-side Stockroom / Live Health Panel
      fillRoundRect(660, 92, 278, 372, 6, "#FFFDF9EE", t.border);
      ctx.fillStyle = t.ink;
      ctx.font = "700 11.5px ui-monospace, monospace";
      const panelTitle =
        curSector === "banking"
          ? "TREASURY & RISK METERS"
          : curSector === "logistics"
          ? "FLEET & SLA TELEMETRY"
          : curSector === "clothing"
          ? "SIZE INVENTORY POOL"
          : "STOCKROOM INVENTORY";
      ctx.fillText(panelTitle, 680, 118);

      const items = stockRef.current.slice(0, 4);
      items.forEach((it, idx) => {
        const by = 138 + idx * 72;
        fillRoundRect(680, by, 238, 56, 5, "#FFFFFF", t.border);
        ctx.font = "600 10.5px ui-monospace, monospace";
        ctx.fillStyle = t.ink;
        ctx.fillText(it.name.toUpperCase().slice(0, 22), 692, by + 20);
        ctx.textAlign = "right";
        ctx.fillStyle = t.muted;
        ctx.fillText(
          `${Number(it.qty_on_hand).toFixed(it.unit === "%" ? 1 : 0)}${it.unit}`,
          906,
          by + 20
        );
        ctx.textAlign = "left";

        const pct = Math.max(
          0.08,
          Math.min(1, it.qty_on_hand / Math.max(1, it.par_level))
        );
        fillRoundRect(692, by + 32, 214, 10, 3, "#EFECE4");
        fillRoundRect(
          692,
          by + 32,
          Math.round(214 * pct),
          10,
          3,
          it.is_low ? "#B5382A" : t.accent
        );
      });

      // Entrance Badge
      fillRoundRect(512, 488, 128, 32, 5, "#1C1714", t.accent);
      ctx.fillStyle = "#F7F4EE";
      ctx.font = "700 10.5px ui-monospace, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        curSector === "logistics" ? "DISPATCH GATE" : "ENTRANCE",
        576,
        508
      );
      ctx.textAlign = "left";

      // 6. Staff behind counter
      for (const s of sc.staff) {
        drawCharacter(s.x, s.y, {
          name: s.name,
          shirt: s.shirt,
          hair: s.hair,
          tagBg: "#1C1714",
          dotColor: s.busyTicks > 0 ? "#38BDF8" : "#22C55E",
          walking: Math.abs(s.targetX - s.x) > 1.5,
          apron: curSector === "coffee" || curSector === "restaurant",
          tick: sc.tick,
        });
      }

      // 7. Moving Agents Y-sorted
      const sorted = [...sc.agents].sort((a, b) => a.y - b.y);
      for (const a of sorted) {
        drawCharacter(a.x, a.y, {
          name: a.name,
          shirt: a.shirt,
          hair: a.hair,
          tagBg: a.tagBg,
          dotColor: a.dotColor,
          walking: a.stage === "entering" || a.stage === "exiting",
          tick: sc.tick,
        });
      }

      // 8. Floating Bubbles
      ctx.font = "bold 11px ui-monospace, monospace";
      for (const b of sc.bubbles) {
        const bw = Math.ceil(ctx.measureText(b.text).width + 16);
        const bx = Math.max(8, Math.min(LOGICAL_W - bw - 8, Math.round(b.x - bw / 2)));
        fillRoundRect(bx, Math.round(b.y), bw, 20, 5, b.bg, b.color);
        ctx.fillStyle = b.color;
        ctx.textBaseline = "middle";
        ctx.fillText(b.text, bx + 8, Math.round(b.y) + 10.5);
        ctx.textBaseline = "alphabetic";
      }

      // 9. Top-left HUD Badge
      fillRoundRect(14, 14, 186, 28, 6, "rgba(255,253,249,0.94)", t.border);
      ctx.fillStyle = "#235E45";
      ctx.beginPath();
      ctx.arc(28, 28, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 11px ui-monospace, monospace";
      ctx.fillStyle = "#1C1714";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `LIVE TWIN · DAY ${String(simDayRef.current).padStart(3, "0")}`,
        38,
        28.5
      );
      ctx.textBaseline = "alphabetic";
    };

    let rafId = 0;
    let lastFrameMs = 0;
    const loop = (now: number) => {
      if (compactRef.current) {
        if (isVisibleRef.current && now - lastFrameMs >= 32) {
          lastFrameMs = now;
          stepSimulation();
          drawScene();
        }
      } else {
        stepSimulation();
        drawScene();
      }
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncDpr);
    };
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * LOGICAL_W;
    const py = ((e.clientY - rect.top) / rect.height) * LOGICAL_H;
    const sc = sceneRef.current;

    for (const st of sc.staff) {
      if (Math.hypot(px - st.x, py - st.y) < 34) {
        setInspectorText(`${st.name} (${st.role}) · Active on ${brandName} floor`);
        return;
      }
    }

    for (const a of sc.agents) {
      if (Math.hypot(px - a.x, py - a.y) < 34) {
        setInspectorText(`${a.name} · ${a.tag} · ${a.detail} (${fmtUsd(a.amount)})`);
        return;
      }
    }

    if (px >= 660) {
      const lowCount = stockItems.filter((i) => i.is_low).length;
      setInspectorText(
        lowCount > 0
          ? `Health Panel · ${lowCount} item(s) at alert threshold`
          : `Health Panel · All tracked ${stockItems.length} metrics healthy`
      );
      return;
    }

    setInspectorText(
      `${brandName} Floor · Day ${simDay} (${simDate}) · ${orderedEvents.length} recent records loaded`
    );
  };

  const lowCount = stockItems.filter((i) => i.is_low).length;

  if (compact) {
    return (
      <div
        ref={containerRef}
        className="flex flex-col border rounded-sm overflow-hidden"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div
          className="px-3 py-1.5 border-b flex items-center justify-between gap-2 text-[11px] font-mono"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
        >
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider font-semibold text-[#235E45] truncate">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isRunning || effectivePlaying ? "bg-[#235E45] animate-pulse" : ""
              }`}
              style={
                !(isRunning || effectivePlaying)
                  ? { backgroundColor: theme.accent }
                  : undefined
              }
            />
            {theme.storefrontTabLabel} · D{simDay}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span style={{ color: theme.muted }} className="tabular-nums">
              {playedCount}/{orderedEvents.length}
            </span>
            {onExpandSpotlight && (
              <button
                type="button"
                onClick={onExpandSpotlight}
                title={`Focus ${brandName} in Spotlight`}
                aria-label={`Focus ${brandName} in Spotlight`}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 border bg-white hover:border-black cursor-pointer"
                style={{ borderColor: theme.border, color: theme.ink }}
              >
                <Maximize2 className="w-2.5 h-2.5" />
                Focus
              </button>
            )}
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full aspect-video block cursor-pointer"
        />

        <div
          className="px-3 py-1.5 border-t flex items-center justify-between gap-2 text-[11px] font-mono"
          style={{
            backgroundColor: theme.surfaceMuted,
            borderColor: theme.border,
            color: theme.muted,
          }}
        >
          <span className="truncate">
            {latestEventText || inspectorText}
          </span>
          {lowCount > 0 && (
            <span className="shrink-0 text-[#B5382A] font-semibold">
              {lowCount} Alert
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-7 grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
      {/* Left: HD Retina Digital Twin Canvas */}
      <div
        className="xl:col-span-8 flex flex-col border rounded-sm overflow-hidden"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div
          className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-wider font-semibold text-[#235E45]">
              <span
                className={`w-2 h-2 rounded-full ${
                  isRunning || isPlaying ? "bg-[#235E45] animate-pulse" : ""
                }`}
                style={
                  !(isRunning || isPlaying)
                    ? { backgroundColor: theme.accent }
                    : undefined
                }
              />
              Live {theme.storefrontTabLabel} Digital Twin · Day {simDay}
            </span>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[11px]">
            <span style={{ color: theme.muted }} className="mr-1 tabular-nums">
              Event {playedCount}/{orderedEvents.length}
            </span>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-2 py-1 border bg-white hover:border-black cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              {isPlaying ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
              className="px-2 py-1 border bg-white hover:border-black cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              {speedMult}×
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(true);
                setReplayVersion((v) => v + 1);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 border bg-white hover:border-black cursor-pointer"
              style={{ borderColor: theme.border }}
            >
              <RotateCcw className="w-3 h-3" />
              Replay
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="w-full aspect-video block cursor-pointer"
        />

        <div
          className="px-3.5 py-2 border-t flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
          style={{
            backgroundColor: theme.surfaceMuted,
            borderColor: theme.border,
            color: theme.muted,
          }}
        >
          <span className="truncate">{inspectorText}</span>
          <span className="shrink-0">Click Floor to Inspect</span>
        </div>
      </div>

      {/* Right: Live Operational Stream */}
      <div
        className="xl:col-span-4 flex flex-col border rounded-sm overflow-hidden"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
        >
          <div>
            <div className="text-xs font-mono uppercase tracking-wider font-semibold">
              LIVE OPERATIONAL STREAM
            </div>
            <div className="text-[11px]" style={{ color: theme.muted }}>
              Replaying real Neon PostgreSQL events · Day {simDay}
            </div>
          </div>
          <span className="h-2 w-2 rounded-full bg-[#235E45]" />
        </div>

        <div className="flex-1 p-3.5 space-y-2 overflow-y-auto max-h-[380px]">
          {lowCount > 0 && (
            <div className="p-2 border border-[#B5382A]/30 bg-[#B5382A]/5 text-[11px] font-mono text-[#B5382A] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{lowCount} operational threshold alert(s) detected</span>
            </div>
          )}

          {streamLog.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono" style={{ color: theme.muted }}>
              Spawning Day {simDay} operational stream...
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: theme.border }}>
              {streamLog.map((entry) => (
                <div key={entry.key} className="py-2 text-xs font-mono flex gap-2">
                  <span style={{ color: theme.muted }} className="shrink-0">
                    {entry.time}
                  </span>
                  <span
                    className="leading-snug"
                    style={{
                      color:
                        entry.tone === "warn"
                          ? "#B5382A"
                          : entry.tone === "promo"
                          ? theme.accent
                          : theme.ink,
                    }}
                  >
                    {entry.text}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          className="px-4 py-3 border-t text-xs space-y-2"
          style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
        >
          <div className="flex items-center justify-between font-mono">
            <span className="inline-flex items-center gap-1.5" style={{ color: theme.muted }}>
              <Sparkles className="w-3.5 h-3.5" style={{ color: theme.accent }} />
              Entity Health
            </span>
            <span className="font-semibold">
              {lowCount > 0 ? `${lowCount} Attention` : "Healthy"}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono text-[11px] pt-1">
            <Link href={`/brands/${slug}/ops`} className="underline">
              Operations Console
            </Link>
            <Link
              href={`/brands/${slug}/analytics`}
              className="inline-flex items-center gap-1 font-semibold"
              style={{ color: theme.accent }}
            >
              Open Analytics
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

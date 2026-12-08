"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Play,
  Pause,
  RotateCcw,
  LayoutGrid,
  Columns2,
  Maximize2,
  ArrowRight,
  Radio,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { SectorDigitalTwin } from "@/components/SectorDigitalTwin";
import { getBrandTheme } from "@/lib/brandThemes";
import { useI18n } from "@/lib/i18n/LanguageProvider";
import type { LiveFloorEntity } from "@/lib/liveFloorQueries";
import type { HoldingClock, SectorType } from "@/lib/types";

interface LiveFloorClientProps {
  clock: HoldingClock | null;
  entities: LiveFloorEntity[];
}

type LayoutMode = "wall3" | "wall2" | "spotlight";
type SectorFilter = "all" | SectorType;

function fmtUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
}

const SECTOR_PILLS: Array<{ key: SectorFilter; label: string }> = [
  { key: "all", label: "ALL" },
  { key: "coffee", label: "COFFEE" },
  { key: "restaurant", label: "RESTAURANT" },
  { key: "clothing", label: "CLOTHING" },
  { key: "logistics", label: "LOGISTICS" },
  { key: "banking", label: "BANKING" },
  { key: "real_estate", label: "REAL ESTATE" },
];

export function LiveFloorClient({ clock, entities }: LiveFloorClientProps) {
  const router = useRouter();
  const { t, fmtUsd: formatUsd, fmtNum, fmtDate } = useI18n();
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [replayVersion, setReplayVersion] = useState(0);
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>("all");
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("wall3");
  const [spotlightSlug, setSpotlightSlug] = useState(
    entities[0]?.brand.slug ?? "alder-roast"
  );

  const anyAutoRunning = entities.some((e) => Boolean(e.brand.is_auto_running));
  const simDay = clock?.current_sim_day ?? 0;
  const simDate = clock?.sim_date ?? "2026-01-01";

  useEffect(() => {
    if (!anyAutoRunning) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch("/api/ops/tick", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { ticked?: boolean };
        if (data.ticked) {
          router.refresh();
        }
      } catch {
        // ignore transient polling error
      }
    }, 15000);
    return () => clearInterval(id);
  }, [anyAutoRunning, router]);

  const filteredEntities =
    sectorFilter === "all"
      ? entities
      : entities.filter((e) => e.brand.sector === sectorFilter);

  const spotlightEntity =
    entities.find((e) => e.brand.slug === spotlightSlug) ?? entities[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Global Twin Wall Controls */}
      <section className="border border-[#262D3B] bg-[#141820] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-[0.14em] text-[#C8A252] flex items-center gap-2">
              <Radio className="w-3.5 h-3.5" />
              {t.liveFloor.eyebrow}
            </div>
            <h1 className="font-serif text-3xl tracking-tight text-[#F2ECE1]">
              {t.liveFloor.title}
            </h1>
            <p className="text-sm text-[#9AA4B2]">
              {t.common.day} {simDay} ({fmtDate(simDate)}) · {t.liveFloor.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 border transition-colors cursor-pointer ${
                isPlaying
                  ? "bg-[#C8A252] text-[#0B0D11] border-[#C8A252] font-semibold hover:bg-[#D8B464]"
                  : "bg-[#191F29] text-[#F2ECE1] border-[#3A4354] hover:border-[#C8A252]"
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> {t.liveFloor.pauseAll}
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> {t.liveFloor.playAll}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSpeedMult((s) => (s === 1 ? 2 : 1))}
              className="px-3 py-2 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] hover:border-[#C8A252] cursor-pointer transition-colors"
              title="Toggle global playback speed"
            >
              {speedMult === 1 ? t.liveFloor.speed1x : t.liveFloor.speed2x}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(true);
                setReplayVersion((v) => v + 1);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#262D3B] bg-[#191F29] text-[#F2ECE1] hover:border-[#C8A252] cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.liveFloor.replayDay}
            </button>

            <div className="h-6 w-px bg-[#262D3B] mx-0.5 hidden sm:block" />

            <div className="inline-flex border border-[#262D3B] bg-[#101319] p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode("wall3")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 transition-colors cursor-pointer ${
                  layoutMode === "wall3"
                    ? "bg-[#262D3B] text-[#F2ECE1] font-semibold"
                    : "text-[#9AA4B2] hover:text-[#F2ECE1]"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {t.liveFloor.grid3}
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("wall2")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 transition-colors cursor-pointer ${
                  layoutMode === "wall2"
                    ? "bg-[#262D3B] text-[#F2ECE1] font-semibold"
                    : "text-[#9AA4B2] hover:text-[#F2ECE1]"
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                {t.liveFloor.grid2}
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("spotlight")}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 transition-colors cursor-pointer ${
                  layoutMode === "spotlight"
                    ? "bg-[#262D3B] text-[#F2ECE1] font-semibold"
                    : "text-[#9AA4B2] hover:text-[#F2ECE1]"
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                {t.liveFloor.spotlight}
              </button>
            </div>
          </div>
        </div>

        {/* Sector Filter Pills */}
        {layoutMode !== "spotlight" && (
          <div className="pt-3 border-t border-[#1E2430] flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="text-[#6E7887] uppercase tracking-wider mr-1">
              {t.common.status}:
            </span>
            {SECTOR_PILLS.map((pill) => {
              const count =
                pill.key === "all"
                  ? entities.length
                  : entities.filter((e) => e.brand.sector === pill.key).length;
              const active = sectorFilter === pill.key;
              const pillLabel =
                pill.key === "all"
                  ? t.liveFloor.allSectors
                  : t.sectors.short[pill.key];
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setSectorFilter(pill.key)}
                  className={`px-2.5 py-1 border transition-colors cursor-pointer ${
                    active
                      ? "bg-[#C8A252] text-[#0B0D11] border-[#C8A252] font-semibold"
                      : "bg-[#191F29] text-[#9AA4B2] border-[#262D3B] hover:border-[#C8A252] hover:text-[#F2ECE1]"
                  }`}
                >
                  {pillLabel} ({count})
                </button>
              );
            })}
          </div>
        )}
      </section>

      {simDay === 0 && (
        <div className="border border-[#C8A252]/40 bg-[#C8A252]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#F2ECE1]">
          <span>
            Simulasi masih berada pada Day 0 baseline. Jalankan simulasi di
            Holding Operations untuk memunculkan aktivitas transaksi di setiap lantai.
          </span>
          <Link
            href="/ops"
            className="px-3 py-1.5 bg-[#C8A252] text-[#0B0D11] font-semibold uppercase tracking-wider"
          >
            Buka Operations →
          </Link>
        </div>
      )}

      {/* Wall Grid Mode (3x3 or 2x2) */}
      {layoutMode !== "spotlight" && (
        <section
          className={
            layoutMode === "wall3"
              ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
              : "grid grid-cols-1 lg:grid-cols-2 gap-5"
          }
        >
          {filteredEntities.map((entity) => {
            const theme = getBrandTheme(entity.brand.slug);
            return (
              <div
                key={entity.brand.slug}
                className="border border-[#262D3B] bg-[#141820] hover:border-[#3A4354] transition-colors flex flex-col overflow-hidden"
              >
                {/* Brand Card Header */}
                <div className="px-3.5 py-2.5 border-b border-[#262D3B] bg-[#101319] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BrandLogo
                      slug={entity.brand.slug}
                      size={24}
                      className="shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-serif text-sm font-semibold text-[#F2ECE1] truncate">
                          {entity.brand.brand_name}
                        </span>
                        {entity.brand.is_auto_running && (
                          <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase bg-[#1B5E42] text-emerald-50 shrink-0">
                            AUTO ON
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono uppercase text-[#9AA4B2]">
                        {entity.brand.sector} · {entity.totalVolume.toLocaleString()} vol
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                    <div className="font-semibold text-[#F2ECE1]">
                      {formatUsd(entity.cumNetRevenue, 0)}
                    </div>
                    <div
                      className={
                        entity.cumNetProfit >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {entity.cumNetProfit >= 0 ? "+" : ""}
                      {formatUsd(entity.cumNetProfit, 0)}
                    </div>
                  </div>
                </div>

                {/* Compact Live Digital Twin */}
                <div className="p-2.5 bg-[#0B0D11]">
                  <SectorDigitalTwin
                    slug={entity.brand.slug}
                    brandName={entity.brand.brand_name}
                    subSector={entity.brand.sub_sector}
                    sector={entity.brand.sector}
                    simDay={simDay}
                    simDate={simDate}
                    isRunning={Boolean(entity.brand.is_auto_running)}
                    theme={theme}
                    events={entity.events}
                    stockItems={entity.stockItems}
                    compact
                    externalPlaying={isPlaying}
                    externalSpeed={speedMult}
                    externalReplayVersion={replayVersion}
                    onExpandSpotlight={() => {
                      setSpotlightSlug(entity.brand.slug);
                      setLayoutMode("spotlight");
                    }}
                  />
                </div>

                {/* Card Footer Links */}
                <div className="px-3.5 py-2 border-t border-[#262D3B] bg-[#141820] flex items-center justify-between text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      setSpotlightSlug(entity.brand.slug);
                      setLayoutMode("spotlight");
                    }}
                    className="underline text-[#9AA4B2] hover:text-[#F2ECE1] cursor-pointer"
                  >
                    Spotlight View
                  </button>
                  <div className="flex items-center gap-3">
                    <Link
                      href={`/brands/${entity.brand.slug}/ops`}
                      className="text-[#9AA4B2] hover:text-[#F2ECE1]"
                    >
                      {t.nav.operations} →
                    </Link>
                    <Link
                      href={`/brands/${entity.brand.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-[#E5C57B] hover:text-[#F2ECE1]"
                    >
                      {t.liveFloor.openTwin}
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Spotlight Mode: 9-brand switcher + full-size SectorDigitalTwin */}
      {layoutMode === "spotlight" && spotlightEntity && (
        <section className="space-y-4">
          <div className="border border-[#262D3B] bg-[#141820] p-3 flex flex-wrap items-center gap-2">
            {entities.map((entity) => {
              const active = entity.brand.slug === spotlightEntity.brand.slug;
              const t = getBrandTheme(entity.brand.slug);
              return (
                <button
                  key={entity.brand.slug}
                  type="button"
                  onClick={() => setSpotlightSlug(entity.brand.slug)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 border text-xs transition-all cursor-pointer ${
                    active
                      ? "font-semibold bg-[#C8A252] text-[#0B0D11] border-[#C8A252]"
                      : "bg-[#191F29] text-[#F2ECE1] border-[#262D3B] hover:border-[#C8A252]"
                  }`}
                  style={
                    active
                      ? undefined
                      : { borderLeftColor: t.accent, borderLeftWidth: "3px" }
                  }
                >
                  <BrandLogo slug={entity.brand.slug} size={18} />
                  <span>{entity.brand.brand_name}</span>
                </button>
              );
            })}
          </div>

          <div className="border border-[#262D3B] bg-[#141820] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#262D3B]">
              <div className="flex items-center gap-3">
                <BrandLogo slug={spotlightEntity.brand.slug} size={32} />
                <div>
                  <h2 className="font-serif text-2xl text-[#F2ECE1]">
                    {spotlightEntity.brand.brand_name}
                  </h2>
                  <p className="text-xs font-mono uppercase text-[#9AA4B2]">
                    {t.sectors.short[spotlightEntity.brand.sector]} · {spotlightEntity.brand.sub_sector} ·
                    {t.liveFloor.revLabel} {formatUsd(spotlightEntity.cumNetRevenue, 0)} ·{" "}
                    {t.common.netProfit} {formatUsd(spotlightEntity.cumNetProfit, 0)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 font-mono text-xs">
                <Link
                  href={`/brands/${spotlightEntity.brand.slug}`}
                  className="px-3 py-1.5 border border-[#3A4354] bg-[#191F29] text-[#F2ECE1] hover:border-[#C8A252]"
                >
                  {t.liveFloor.openTwin} →
                </Link>
                <Link
                  href={`/brands/${spotlightEntity.brand.slug}/ops`}
                  className="px-3 py-1.5 bg-[#C8A252] text-[#0B0D11] font-semibold hover:bg-[#D8B464]"
                >
                  {t.nav.operations} →
                </Link>
              </div>
            </div>

            <div className="text-[#1C1714]">
              <SectorDigitalTwin
                slug={spotlightEntity.brand.slug}
                brandName={spotlightEntity.brand.brand_name}
                subSector={spotlightEntity.brand.sub_sector}
                sector={spotlightEntity.brand.sector}
                simDay={simDay}
                simDate={simDate}
                isRunning={Boolean(spotlightEntity.brand.is_auto_running)}
                theme={getBrandTheme(spotlightEntity.brand.slug)}
                events={spotlightEntity.events}
                stockItems={spotlightEntity.stockItems}
                externalPlaying={isPlaying}
                externalSpeed={speedMult}
                externalReplayVersion={replayVersion}
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

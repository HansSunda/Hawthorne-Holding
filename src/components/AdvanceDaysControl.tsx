"use client";

import { useState } from "react";
import { FastForward, Loader2, Minus, Play, Plus } from "lucide-react";
import { useI18n } from "@/lib/i18n/LanguageProvider";

interface AdvanceDaysControlProps {
  disabled?: boolean;
  advancing?: boolean;
  progressLabel?: string | null;
  onAdvance: (days: number) => void | Promise<void>;
  inkColor?: string;
  borderColor?: string;
  mutedColor?: string;
  maxDays?: number;
  defaultDays?: number;
  dark?: boolean;
}

export function AdvanceDaysControl({
  disabled = false,
  advancing = false,
  progressLabel = null,
  onAdvance,
  inkColor = "#1C1714",
  borderColor = "#E2DACD",
  mutedColor = "#5C4B3E",
  maxDays = 365,
  defaultDays = 7,
  dark = false,
}: AdvanceDaysControlProps) {
  const { t } = useI18n();
  const [rawDays, setRawDays] = useState<string>(String(defaultDays));

  function clampDays(val: string): number {
    const parsed = Number.parseInt(val, 10);
    if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return 1;
    return Math.max(1, Math.min(maxDays, parsed));
  }

  function step(delta: number) {
    const next = Math.max(1, Math.min(maxDays, clampDays(rawDays) + delta));
    setRawDays(String(next));
  }

  function submitCustom() {
    const n = clampDays(rawDays);
    setRawDays(String(n));
    void onAdvance(n);
  }

  const isDisabled = disabled || advancing;

  const effInk = dark ? "#F2ECE1" : inkColor;
  const effBorder = dark ? "#262D3B" : borderColor;
  const effMuted = dark ? "#9AA4B2" : mutedColor;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => void onAdvance(1)}
        className={`inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-mono uppercase tracking-wider active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer ${
          dark
            ? "border-[#3A4354] bg-[#191F29] text-[#F2ECE1] hover:border-[#C8A252] hover:text-[#E5C57B]"
            : "bg-white hover:bg-[#EFECE4]"
        }`}
        style={dark ? undefined : { borderColor: effBorder, color: effInk }}
      >
        <Play className="w-3 h-3" />
        {t.ops.advancePlus1}
      </button>

      <div
        className={`inline-flex items-stretch border transition-colors ${
          dark
            ? "bg-[#191F29] border-[#262D3B] focus-within:border-[#C8A252]"
            : "bg-white focus-within:border-[#1C1714]"
        }`}
        style={dark ? undefined : { borderColor: effBorder }}
      >
        <button
          type="button"
          disabled={isDisabled || clampDays(rawDays) <= 1}
          onClick={() => step(-1)}
          aria-label="Decrease days"
          className={`px-2 py-2 transition-colors disabled:opacity-40 cursor-pointer ${
            dark ? "hover:bg-white/10 hover:text-[#F2ECE1]" : "hover:bg-black/5"
          }`}
          style={{ color: effMuted }}
        >
          <Minus className="w-3 h-3" />
        </button>

        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label="Custom days to advance"
          value={rawDays}
          disabled={isDisabled}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/[^0-9]/g, "").slice(0, 3);
            setRawDays(cleaned);
          }}
          onBlur={() => setRawDays(String(clampDays(rawDays)))}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitCustom();
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              step(e.shiftKey ? 5 : 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              step(e.shiftKey ? -5 : -1);
            }
          }}
          className="w-11 py-2 text-center text-xs font-mono tabular-nums bg-transparent focus:outline-none disabled:opacity-50"
          style={{ color: effInk }}
        />

        <button
          type="button"
          disabled={isDisabled || clampDays(rawDays) >= maxDays}
          onClick={() => step(1)}
          aria-label="Increase days"
          className={`px-2 py-2 transition-colors disabled:opacity-40 cursor-pointer ${
            dark ? "hover:bg-white/10 hover:text-[#F2ECE1]" : "hover:bg-black/5"
          }`}
          style={{ color: effMuted }}
        >
          <Plus className="w-3 h-3" />
        </button>

        <span
          className="self-center pr-2 text-[10px] font-mono uppercase tracking-wider select-none"
          style={{ color: effMuted }}
        >
          {t.ops.advanceDaysUnit}
        </span>

        <button
          type="button"
          disabled={isDisabled}
          onClick={submitCustom}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer ${
            dark
              ? "bg-[#C8A252] text-[#0B0D11] font-semibold hover:bg-[#D8B464]"
              : "text-[#F7F4EE] hover:opacity-90"
          }`}
          style={dark ? undefined : { backgroundColor: effInk }}
        >
          {advancing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progressLabel ? `${t.ops.simulating} ${progressLabel}` : `${t.ops.simulating}...`}
            </>
          ) : (
            <>
              <FastForward className="w-3.5 h-3.5" />
              {t.ops.advanceCustomPrefix}
            </>
          )}
        </button>
      </div>
    </div>
  );
}

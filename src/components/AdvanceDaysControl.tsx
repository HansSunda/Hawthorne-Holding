"use client";

import { useState } from "react";
import { FastForward, Loader2, Minus, Play, Plus } from "lucide-react";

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
}: AdvanceDaysControlProps) {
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

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={isDisabled}
        onClick={() => void onAdvance(1)}
        className="inline-flex items-center gap-1.5 px-3 py-2 border bg-white text-xs font-mono uppercase tracking-wider hover:bg-[#EFECE4] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
        style={{ borderColor, color: inkColor }}
      >
        <Play className="w-3 h-3" />
        +1 Day
      </button>

      <div
        className="inline-flex items-stretch border bg-white transition-colors focus-within:border-[#1C1714]"
        style={{ borderColor }}
      >
        <button
          type="button"
          disabled={isDisabled || clampDays(rawDays) <= 1}
          onClick={() => step(-1)}
          aria-label="Decrease days"
          className="px-2 py-2 hover:bg-black/5 transition-colors disabled:opacity-40 cursor-pointer"
          style={{ color: mutedColor }}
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
          style={{ color: inkColor }}
        />

        <button
          type="button"
          disabled={isDisabled || clampDays(rawDays) >= maxDays}
          onClick={() => step(1)}
          aria-label="Increase days"
          className="px-2 py-2 hover:bg-black/5 transition-colors disabled:opacity-40 cursor-pointer"
          style={{ color: mutedColor }}
        >
          <Plus className="w-3 h-3" />
        </button>

        <span
          className="self-center pr-2 text-[10px] font-mono uppercase tracking-wider select-none"
          style={{ color: mutedColor }}
        >
          DAYS
        </span>

        <button
          type="button"
          disabled={isDisabled}
          onClick={submitCustom}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[#F7F4EE] hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
          style={{ backgroundColor: inkColor }}
        >
          {advancing ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {progressLabel ? `Simulating ${progressLabel}` : "Simulating..."}
            </>
          ) : (
            <>
              <FastForward className="w-3.5 h-3.5" />
              Advance
            </>
          )}
        </button>
      </div>
    </div>
  );
}

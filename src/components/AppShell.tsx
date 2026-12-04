"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Menu, X, LogOut, ShieldCheck } from "lucide-react";
import type { AuthUser, HoldingClock } from "@/lib/types";

interface AppShellProps {
  children: React.ReactNode;
  user: AuthUser | null;
  clock?: HoldingClock | null;
  consolidatedCash?: number;
}

function formatUsd(val: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(val);
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  admin: "bg-[#1C1714] text-[#F7F4EE] border-[#1C1714]",
  manager: "bg-[#B45F24]/15 text-[#8A4314] border-[#B45F24]/30",
  analyst: "bg-[#2E473B]/15 text-[#2E473B] border-[#2E473B]/30",
  customer: "bg-[#EFECE4] text-[#5C4B3E] border-[#E2DACD]",
};

export function AppShell({
  children,
  user,
  clock,
  consolidatedCash,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const navItems = [
    { href: "/", label: "Holding" },
    { href: "/ops", label: "Operations" },
    { href: "/decisions", label: "Decisions" },
    { href: "/analytics", label: "Analytics" },
    { href: "/sql-lab", label: "SQL Lab" },
  ];

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setMobileOpen(false);
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F4EE] text-[#1C1714] overflow-x-clip">
      <header className="sticky top-0 z-30 border-b border-[#E2DACD] bg-[#F7F4EE]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-4">
          {/* Left: Brand */}
          <div className="flex items-center justify-start min-w-0">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="group flex items-baseline gap-2.5 whitespace-nowrap"
            >
              <span className="font-serif text-xl sm:text-2xl tracking-tight font-medium text-[#1C1714]">
                Hawthorne &amp; Co.
              </span>
              <span className="hidden xl:inline text-xs font-mono uppercase tracking-[0.14em] text-[#5C4B3E]">
                Holdings
              </span>
            </Link>
          </div>

          {/* Center: Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center justify-center gap-1 lg:gap-2"
          >
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 text-sm whitespace-nowrap transition-colors ${
                    active
                      ? "bg-[#1C1714] text-[#F7F4EE] font-medium"
                      : "text-[#5C4B3E] hover:text-[#1C1714] hover:bg-[#EFECE4]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Account + Mobile Menu */}
          <div className="flex items-center justify-end gap-2 min-w-0">
            {user ? (
              <div className="hidden sm:flex items-center gap-2 min-w-0">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#E2DACD] bg-white text-xs truncate max-w-[200px] hover:border-[#1C1714]"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B45F24] shrink-0" />
                  <span className="font-medium truncate">{user.display_name}</span>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                      ROLE_BADGE_STYLES[user.role] ?? ROLE_BADGE_STYLES.customer
                    }`}
                  >
                    {user.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  title="Sign out"
                  className="p-1.5 border border-[#E2DACD] bg-white text-[#5C4B3E] hover:text-[#1C1714] hover:border-[#1C1714] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden md:inline-flex items-center px-3 py-1.5 border border-[#1C1714] text-xs font-mono uppercase tracking-wider text-[#1C1714] hover:bg-[#1C1714] hover:text-[#F7F4EE] transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 border border-[#E2DACD] bg-white text-[#1C1714]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-[#E2DACD] bg-[#F7F4EE] px-4 py-4 space-y-3">
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`px-3 py-2 text-sm ${
                      active
                        ? "bg-[#1C1714] text-[#F7F4EE] font-medium"
                        : "text-[#5C4B3E] hover:bg-[#EFECE4]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>

            {typeof consolidatedCash === "number" && (
              <div className="px-3 py-2 border border-[#E2DACD] bg-white flex items-center justify-between text-xs font-mono">
                <span className="text-[#5C4B3E]">GROUP CASH</span>
                <span className="font-semibold text-[#1C1714] tabular-nums">
                  {formatUsd(consolidatedCash)}
                </span>
              </div>
            )}

            {user ? (
              <div className="pt-2 border-t border-[#E2DACD] flex items-center justify-between text-xs">
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <div className="font-medium text-[#1C1714]">{user.display_name}</div>
                  <div className="font-mono uppercase text-[#5C4B3E]">{user.role} · Account</div>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="px-2.5 py-1 border border-[#E2DACD] bg-white text-[#1C1714]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="block w-full text-center px-3 py-2 border border-[#1C1714] bg-[#1C1714] text-[#F7F4EE] text-xs font-mono uppercase tracking-wider"
              >
                Sign In / Register
              </Link>
            )}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      <footer className="border-t border-[#E2DACD] bg-[#EFECE4]/60 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs text-[#5C4B3E]">
          <div className="font-mono">
            HAWTHORNE &amp; CO. HOLDINGS · 9 SUBSIDIARIES · 4 SECTORS
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono">
            {typeof consolidatedCash === "number" && (
              <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#E2DACD] bg-white text-[#1C1714] tabular-nums">
                <span className="text-[#5C4B3E]">CONSOLIDATED CASH</span>
                <span className="font-semibold">{formatUsd(consolidatedCash)}</span>
              </div>
            )}
            <div className="inline-flex items-center gap-2 px-2.5 py-1 border border-[#E2DACD] bg-white text-[#1C1714] tabular-nums">
              <span
                className={`h-2 w-2 rounded-full ${
                  clock?.is_running ? "bg-emerald-700" : "bg-[#B45F24]"
                }`}
              />
              <span>
                DAY {String(clock?.current_sim_day ?? 0).padStart(3, "0")} ·{" "}
                {clock?.sim_date ?? "2026-01-01"} ·{" "}
                {clock?.is_running ? "RUNNING" : "PAUSED"}
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

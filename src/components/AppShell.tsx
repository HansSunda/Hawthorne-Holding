"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Menu,
  X,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  BRAND_DIRECTORY,
  SECTOR_GROUPS,
  getBrandMeta,
  getBrandTheme,
} from "@/lib/brandThemes";
import type { AuthUser, HoldingClock } from "@/lib/types";

interface AppShellProps {
  children: React.ReactNode;
  user: AuthUser | null;
  clock?: HoldingClock | null;
  consolidatedCash?: number;
  activeBrandSlug?: string | null;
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
  activeBrandSlug = null,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const theme = getBrandTheme(activeBrandSlug);
  const activeMeta = activeBrandSlug ? getBrandMeta(activeBrandSlug) : null;

  const navItems = activeBrandSlug
    ? [
        { href: `/brands/${activeBrandSlug}`, label: theme.storefrontTabLabel },
        { href: `/brands/${activeBrandSlug}/ops`, label: "Operations" },
        { href: `/brands/${activeBrandSlug}/decisions`, label: "Decisions" },
        { href: `/brands/${activeBrandSlug}/analytics`, label: "Analytics" },
        { href: `/brands/${activeBrandSlug}/sql-lab`, label: "SQL Lab" },
      ]
    : [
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

  function renderSidebarContents(onNavigate?: () => void) {
    return (
      <div className="flex flex-col h-full py-4 px-3 space-y-5 overflow-y-auto">
        <div>
          <div className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#7D6C5D]">
            HOLDING GROUP
          </div>
          <Link
            href="/"
            onClick={onNavigate}
            className={`flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-sm transition-colors ${
              !activeBrandSlug
                ? "bg-[#1C1714] text-[#F7F4EE]"
                : "text-[#3D3128] hover:bg-black/5"
            }`}
          >
            <BrandLogo slug="holding" size={22} className="shrink-0" />
            <span className="truncate">Hawthorne Command Center</span>
          </Link>
        </div>

        {SECTOR_GROUPS.map((group) => {
          const items = BRAND_DIRECTORY.filter(
            (b) => b.sector === group.sector
          );
          return (
            <div key={group.sector}>
              <div className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#7D6C5D]">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = activeBrandSlug === item.slug;
                  return (
                    <Link
                      key={item.slug}
                      href={`/brands/${item.slug}`}
                      onClick={onNavigate}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-sm transition-colors ${
                        isActive
                          ? "font-semibold bg-white shadow-xs"
                          : "text-[#493B30] hover:bg-black/5"
                      }`}
                      style={
                        isActive
                          ? {
                              color: theme.ink,
                              borderLeft: `3px solid ${item.accent}`,
                            }
                          : undefined
                      }
                    >
                      <BrandLogo slug={item.slug} size={22} className="shrink-0" />
                      <span className="truncate">{item.brand_name}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex overflow-x-clip transition-colors duration-200"
      style={{ backgroundColor: theme.bg, color: theme.ink }}
    >
      {/* Desktop Collapsible Left Sector Sidebar */}
      {desktopSidebarOpen && (
        <aside
          aria-label="Subsidiary directory sidebar"
          className="hidden lg:flex lg:flex-col w-60 shrink-0 border-r sticky top-0 h-screen"
          style={{
            backgroundColor: theme.headerBg,
            borderColor: theme.border,
          }}
        >
          <div
            className="h-16 px-3.5 flex items-center justify-between border-b shrink-0"
            style={{ borderColor: theme.border }}
          >
            <Link href="/" className="flex items-center gap-2.5 min-w-0">
              <BrandLogo slug="holding" size={28} className="shrink-0" />
              <div className="min-w-0 leading-tight">
                <div className="font-serif text-xs font-semibold tracking-wider text-[#1C1714] truncate">
                  HAWTHORNE &amp; CO.
                </div>
                <div className="text-[9px] font-mono uppercase tracking-[0.14em] text-[#7D6C5D] truncate">
                  International Holdings
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen(false)}
              title="Collapse sidebar"
              className="p-1 hover:bg-black/5 rounded-sm cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
          {renderSidebarContents()}
        </aside>
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Sticky Top Header */}
        <header
          className="sticky top-0 z-30 border-b backdrop-blur-sm"
          style={{
            backgroundColor: `${theme.bg}F2`,
            borderColor: theme.border,
          }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-4">
            {/* Left: Sidebar toggle + Active Brand Title */}
            <div className="flex items-center justify-start gap-2.5 min-w-0">
              {!desktopSidebarOpen && (
                <button
                  type="button"
                  onClick={() => setDesktopSidebarOpen(true)}
                  title="Open subsidiary directory"
                  className="hidden lg:inline-flex p-1.5 border bg-white/80 hover:bg-white cursor-pointer"
                  style={{ borderColor: theme.border }}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              )}

              <Link
                href={activeBrandSlug ? `/brands/${activeBrandSlug}` : "/"}
                onClick={() => setMobileOpen(false)}
                className="group flex items-center gap-2.5 min-w-0 whitespace-nowrap"
              >
                <BrandLogo
                  slug={activeMeta?.slug ?? "holding"}
                  size={26}
                  className="shrink-0"
                />
                <span className="font-serif text-xl sm:text-2xl tracking-tight font-medium truncate">
                  {activeMeta ? activeMeta.short_name : "Hawthorne & Co."}
                </span>
                <span
                  className="hidden xl:inline text-xs font-mono uppercase tracking-[0.14em]"
                  style={{ color: theme.muted }}
                >
                  {activeMeta ? activeMeta.est_label : "HOLDINGS"}
                </span>
              </Link>
            </div>

            {/* Center: Desktop Underline Tabs (identical to Alder & Roast) */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center justify-center gap-1 lg:gap-3"
            >
              {navItems.map((item) => {
                const isRoot =
                  item.href === "/" ||
                  (activeBrandSlug &&
                    item.href === `/brands/${activeBrandSlug}`);
                const active = isRoot
                  ? pathname === item.href
                  : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors border-b-2"
                    style={{
                      borderColor: active ? theme.accent : "transparent",
                      color: active ? theme.ink : theme.muted,
                    }}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Account + Mobile Menu */}
            <div className="flex items-center justify-end gap-2 min-w-0">
              {user ? (
                <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                  <Link
                    href="/login"
                    className="inline-flex items-center gap-2 px-2.5 py-1 border bg-white text-xs max-w-[205px] hover:border-black"
                    style={{ borderColor: theme.border }}
                  >
                    <span className="font-medium truncate">
                      {user.display_name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                        ROLE_BADGE_STYLES[user.role] ??
                        ROLE_BADGE_STYLES.customer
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
                    className="p-1.5 border bg-white hover:border-black cursor-pointer"
                    style={{ borderColor: theme.border, color: theme.muted }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="hidden md:inline-flex items-center px-3 py-1.5 border text-xs font-mono uppercase tracking-wider hover:bg-black hover:text-white transition-colors whitespace-nowrap"
                  style={{ borderColor: theme.ink, color: theme.ink }}
                >
                  Sign In
                </Link>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle navigation & subsidiaries"
                className="lg:hidden p-2 border bg-white"
                style={{ borderColor: theme.border, color: theme.ink }}
              >
                {mobileOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Drawer (Sub-tabs + Full 9-Brand Sector Directory) */}
          {mobileOpen && (
            <div
              className="lg:hidden border-t max-h-[80vh] overflow-y-auto px-4 py-4 space-y-4"
              style={{
                backgroundColor: theme.bg,
                borderColor: theme.border,
              }}
            >
              <div className="flex flex-col gap-1">
                {navItems.map((item) => {
                  const isRoot =
                    item.href === "/" ||
                    (activeBrandSlug &&
                      item.href === `/brands/${activeBrandSlug}`);
                  const active = isRoot
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="px-3 py-2 text-sm font-medium border-l-2"
                      style={{
                        borderColor: active ? theme.accent : "transparent",
                        backgroundColor: active ? "#FFFFFF" : "transparent",
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </div>

              <div
                className="border-t pt-3"
                style={{ borderColor: theme.border }}
              >
                {renderSidebarContents(() => setMobileOpen(false))}
              </div>

              {typeof consolidatedCash === "number" && (
                <div
                  className="px-3 py-2 border bg-white flex items-center justify-between text-xs font-mono"
                  style={{ borderColor: theme.border }}
                >
                  <span style={{ color: theme.muted }}>GROUP CASH</span>
                  <span className="font-semibold tabular-nums">
                    {formatUsd(consolidatedCash)}
                  </span>
                </div>
              )}

              {user ? (
                <div
                  className="pt-2 border-t flex items-center justify-between text-xs"
                  style={{ borderColor: theme.border }}
                >
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                  >
                    <div className="font-medium">{user.display_name}</div>
                    <div
                      className="font-mono uppercase"
                      style={{ color: theme.muted }}
                    >
                      {user.role} · Account
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    className="px-2.5 py-1 border bg-white"
                    style={{ borderColor: theme.border }}
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="block w-full text-center px-3 py-2 text-xs font-mono uppercase tracking-wider text-white"
                  style={{ backgroundColor: theme.ink }}
                >
                  Sign In / Register
                </Link>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 w-full">{children}</main>

        <footer
          className="border-t py-6 mt-12"
          style={{
            backgroundColor: theme.headerBg,
            borderColor: theme.border,
          }}
        >
          <div
            className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs"
            style={{ color: theme.muted }}
          >
            <div className="font-mono">
              {activeMeta
                ? `${activeMeta.brand_name.toUpperCase()} · PART OF HAWTHORNE & CO. HOLDINGS`
                : "HAWTHORNE & CO. HOLDINGS · 9 SUBSIDIARIES · 5 SECTORS"}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono">
              {typeof consolidatedCash === "number" && (
                <div
                  className="inline-flex items-center gap-2 px-2.5 py-1 border bg-white tabular-nums"
                  style={{ borderColor: theme.border, color: theme.ink }}
                >
                  <span style={{ color: theme.muted }}>GROUP CASH</span>
                  <span className="font-semibold">
                    {formatUsd(consolidatedCash)}
                  </span>
                </div>
              )}
              <div
                className="inline-flex items-center gap-2 px-2.5 py-1 border bg-white tabular-nums"
                style={{ borderColor: theme.border, color: theme.ink }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: clock?.is_running
                      ? "#235E45"
                      : theme.accent,
                  }}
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
    </div>
  );
}

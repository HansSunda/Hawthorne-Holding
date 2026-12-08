"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Menu,
  X,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  MonitorPlay,
  Settings,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useI18n } from "@/lib/i18n/LanguageProvider";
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

const ROLE_BADGE_STYLES_LIGHT: Record<string, string> = {
  admin: "bg-[#1C1714] text-[#F7F4EE] border-[#1C1714]",
  manager: "bg-[#B45F24]/15 text-[#8A4314] border-[#B45F24]/30",
  analyst: "bg-[#2E473B]/15 text-[#2E473B] border-[#2E473B]/30",
  customer: "bg-[#EFECE4] text-[#5C4B3E] border-[#E2DACD]",
};

const ROLE_BADGE_STYLES_DARK: Record<string, string> = {
  admin: "bg-[#C8A252] text-[#0B0D11] border-[#C8A252] font-semibold",
  manager: "bg-[#C8A252]/15 text-[#E5C57B] border-[#C8A252]/35",
  analyst: "bg-emerald-950/80 text-emerald-300 border-emerald-700/50",
  customer: "bg-[#191F29] text-[#9AA4B2] border-[#262D3B]",
};

const SIDEBAR_STORAGE_KEY = "hawthorne_desktop_sidebar_open";

export function AppShell({
  children,
  user,
  clock,
  consolidatedCash,
  activeBrandSlug = null,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, t, fmtUsd, fmtDate } = useI18n();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "true") {
        setDesktopSidebarOpen(true);
      }
    } catch {
      // ignore storage access errors
    }
    const rafId = window.requestAnimationFrame(() => setHasMounted(true));
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  function setSidebarOpenPersisted(next: boolean) {
    setDesktopSidebarOpen(next);
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "true" : "false");
    } catch {
      // ignore storage access errors
    }
  }

  const theme = getBrandTheme(activeBrandSlug);
  const activeMeta = activeBrandSlug ? getBrandMeta(activeBrandSlug) : null;
  const isHoldingDark = !activeBrandSlug;
  const roleBadgeMap = isHoldingDark
    ? ROLE_BADGE_STYLES_DARK
    : ROLE_BADGE_STYLES_LIGHT;

  const navItems = activeBrandSlug
    ? [
        {
          href: `/brands/${activeBrandSlug}`,
          label:
            (activeMeta && t.nav.storefrontBySector[activeMeta.sector]) ||
            theme.storefrontTabLabel,
        },
        { href: `/brands/${activeBrandSlug}/ops`, label: t.nav.operations },
        { href: `/brands/${activeBrandSlug}/decisions`, label: t.nav.decisions },
        { href: `/brands/${activeBrandSlug}/analytics`, label: t.nav.analytics },
        { href: `/brands/${activeBrandSlug}/sql-lab`, label: t.nav.sqlLab },
        ...(activeBrandSlug === "hawthorne-properties"
          ? [
              {
                href: `/brands/${activeBrandSlug}/configuration`,
                label: t.nav.configuration,
              },
            ]
          : []),
      ]
    : [
        { href: "/", label: t.nav.holding },
        { href: "/live-floor", label: t.nav.liveFloor },
        { href: "/ops", label: t.nav.operations },
        { href: "/decisions", label: t.nav.decisions },
        { href: "/analytics", label: t.nav.analytics },
        { href: "/sql-lab", label: t.nav.sqlLab },
        ...(user?.role === "admin" || user?.role === "analyst"
          ? [{ href: "/configuration", label: t.nav.configuration }]
          : []),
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

  function renderSidebarContents(onNavigate?: () => void, hidden = false) {
    return (
      <div className="flex flex-col h-full py-4 px-3 space-y-5 overflow-y-auto">
        <div>
          <div
            className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.16em]"
            style={{ color: isHoldingDark ? "#6E7887" : theme.muted }}
          >
            {t.nav.holdingGroup}
          </div>
          <div className="space-y-0.5">
            <Link
              href="/"
              onClick={onNavigate}
              tabIndex={hidden ? -1 : undefined}
              className={`flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-sm transition-colors ${
                !activeBrandSlug && pathname === "/"
                  ? "bg-[#191F29] text-[#F2ECE1] border-l-2 border-[#C8A252]"
                  : isHoldingDark
                  ? "text-[#9AA4B2] hover:text-[#F2ECE1] hover:bg-white/5"
                  : "hover:bg-black/5"
              }`}
              style={
                !activeBrandSlug && pathname === "/"
                  ? undefined
                  : isHoldingDark
                  ? undefined
                  : { color: theme.ink }
              }
            >
              <BrandLogo slug="holding" size={22} className="shrink-0" />
              <span className="truncate">{t.nav.commandCenter}</span>
            </Link>
            <Link
              href="/live-floor"
              onClick={onNavigate}
              tabIndex={hidden ? -1 : undefined}
              className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors ${
                !activeBrandSlug && pathname.startsWith("/live-floor")
                  ? "bg-[#191F29] text-[#F2ECE1] border-l-2 border-[#C8A252]"
                  : isHoldingDark
                  ? "text-[#9AA4B2] hover:text-[#F2ECE1] hover:bg-white/5"
                  : "hover:bg-black/5"
              }`}
              style={
                !activeBrandSlug && pathname.startsWith("/live-floor")
                  ? undefined
                  : isHoldingDark
                  ? undefined
                  : { color: theme.ink }
              }
            >
              <MonitorPlay
                className="w-4 h-4 shrink-0 ml-0.5"
                style={{ color: isHoldingDark ? "#C8A252" : theme.accent }}
              />
              <span className="truncate">{t.nav.liveFloorTwins}</span>
            </Link>
            {(user?.role === "admin" || user?.role === "analyst") && (
              <Link
                href="/configuration"
                onClick={onNavigate}
                tabIndex={hidden ? -1 : undefined}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs font-medium rounded-sm transition-colors ${
                  !activeBrandSlug && pathname.startsWith("/configuration")
                    ? "bg-[#191F29] text-[#F2ECE1] border-l-2 border-[#C8A252]"
                    : isHoldingDark
                    ? "text-[#9AA4B2] hover:text-[#F2ECE1] hover:bg-white/5"
                    : "hover:bg-black/5"
                }`}
                style={
                  !activeBrandSlug && pathname.startsWith("/configuration")
                    ? undefined
                    : isHoldingDark
                    ? undefined
                    : { color: theme.ink }
                }
              >
                <Settings
                  className="w-4 h-4 shrink-0 ml-0.5"
                  style={{ color: isHoldingDark ? "#C8A252" : theme.accent }}
                />
                <span className="truncate">{t.nav.configuration}</span>
              </Link>
            )}
          </div>
        </div>

        {SECTOR_GROUPS.map((group) => {
          const items = BRAND_DIRECTORY.filter(
            (b) => b.sector === group.sector
          );
          return (
            <div key={group.sector}>
              <div
                className="px-2 pb-1.5 text-[10px] font-mono uppercase tracking-[0.16em]"
                style={{ color: isHoldingDark ? "#6E7887" : theme.muted }}
              >
                {t.sectors.short[group.sector]}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const isActive = activeBrandSlug === item.slug;
                  return (
                    <Link
                      key={item.slug}
                      href={`/brands/${item.slug}`}
                      onClick={onNavigate}
                      tabIndex={hidden ? -1 : undefined}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 text-xs rounded-sm transition-colors ${
                        isActive
                          ? isHoldingDark
                            ? "font-semibold bg-[#191F29] text-[#F2ECE1]"
                            : "font-semibold bg-white shadow-xs"
                          : isHoldingDark
                          ? "text-[#9AA4B2] hover:text-[#F2ECE1] hover:bg-white/5"
                          : "hover:bg-black/5"
                      }`}
                      style={
                        isActive
                          ? {
                              color: isHoldingDark ? "#F2ECE1" : theme.ink,
                              borderLeft: `3px solid ${item.accent}`,
                            }
                          : isHoldingDark
                          ? undefined
                          : { color: theme.ink }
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
      className={`min-h-screen flex overflow-x-clip transition-colors duration-200 ${
        isHoldingDark ? "[color-scheme:dark]" : ""
      }`}
      style={{ backgroundColor: theme.bg, color: theme.ink }}
    >
      {/* Desktop Collapsible Left Sector Sidebar (Adapts to active Holding/Company theme) */}
      <aside
        aria-label="Subsidiary directory sidebar"
        aria-hidden={!desktopSidebarOpen}
        className={`hidden lg:block shrink-0 sticky top-0 h-screen overflow-hidden ${
          hasMounted
            ? "transition-[width,border-color,background-color,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            : ""
        } ${
          desktopSidebarOpen
            ? "w-60 border-r"
            : "w-0 border-r-0 pointer-events-none select-none"
        }`}
        style={{
          backgroundColor: theme.headerBg,
          color: theme.ink,
          borderColor: desktopSidebarOpen ? theme.border : "transparent",
        }}
      >
        <div
          className={`w-60 h-full flex flex-col ${
            hasMounted
              ? "transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              : ""
          } ${
            desktopSidebarOpen
              ? "translate-x-0 opacity-100"
              : "-translate-x-5 opacity-0"
          }`}
        >
          <div
            className="h-16 px-3.5 flex items-center justify-between border-b shrink-0"
            style={{ borderColor: theme.border }}
          >
            <Link
              href="/"
              tabIndex={desktopSidebarOpen ? 0 : -1}
              className="flex items-center gap-2.5 min-w-0"
            >
              <BrandLogo slug="holding" size={28} className="shrink-0" />
              <div className="min-w-0 leading-tight">
                <div
                  className="font-serif text-xs font-semibold tracking-wider truncate"
                  style={{ color: theme.ink }}
                >
                  HAWTHORNE &amp; CO.
                </div>
                <div
                  className="text-[9px] font-mono uppercase tracking-[0.14em] truncate"
                  style={{ color: isHoldingDark ? "#C8A252" : theme.accent }}
                >
                  {t.nav.internationalHoldings}
                </div>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpenPersisted(false)}
              tabIndex={desktopSidebarOpen ? 0 : -1}
              title={t.nav.collapseSidebar}
              aria-label={t.nav.collapseSidebar}
              className={`p-1 rounded-sm active:scale-95 transition-all duration-200 cursor-pointer ${
                isHoldingDark
                  ? "text-[#9AA4B2] hover:text-[#F2ECE1] hover:bg-white/5"
                  : "hover:bg-black/5"
              }`}
              style={isHoldingDark ? undefined : { color: theme.muted }}
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>
          {renderSidebarContents(undefined, !desktopSidebarOpen)}
        </div>
      </aside>

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Sticky Top Header */}
        <header
          className="sticky top-0 z-30 border-b backdrop-blur-sm"
          style={{
            backgroundColor: isHoldingDark
              ? "rgba(16, 19, 25, 0.92)"
              : `${theme.bg}F2`,
            borderColor: theme.border,
          }}
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-4">
            {/* Left: Sidebar toggle + Active Brand Title */}
            <div className="flex items-center justify-start gap-2.5 min-w-0">
              <div
                className={`hidden lg:flex items-center overflow-hidden ${
                  hasMounted
                    ? "transition-[max-width,opacity,transform,margin] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    : ""
                } ${
                  desktopSidebarOpen
                    ? "max-w-0 opacity-0 -translate-x-2 pointer-events-none -mr-2.5"
                    : "max-w-10 opacity-100 translate-x-0 mr-0"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSidebarOpenPersisted(true)}
                  tabIndex={desktopSidebarOpen ? -1 : 0}
                  title={t.nav.openDirectory}
                  aria-label={t.nav.openDirectory}
                  className={`p-1.5 border active:scale-95 transition-all duration-200 cursor-pointer shrink-0 ${
                    isHoldingDark
                      ? "bg-[#141820] border-[#262D3B] text-[#F2ECE1] hover:border-[#C8A252]"
                      : "bg-white/80 hover:bg-white"
                  }`}
                  style={isHoldingDark ? undefined : { borderColor: theme.border }}
                >
                  <PanelLeftOpen className="w-4 h-4" />
                </button>
              </div>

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
                <span className="font-serif text-lg xl:text-2xl tracking-tight font-medium truncate">
                  {activeMeta ? activeMeta.short_name : "Hawthorne & Co."}
                </span>
                <span
                  className="hidden 2xl:inline text-xs font-mono uppercase tracking-[0.14em]"
                  style={{ color: isHoldingDark ? "#C8A252" : theme.muted }}
                >
                  {activeMeta ? activeMeta.est_label : "HOLDINGS"}
                </span>
              </Link>
            </div>

            {/* Center: Desktop Underline Tabs */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center justify-center gap-0 lg:gap-1 xl:gap-3"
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
                    className="px-2 xl:px-2.5 py-2 text-sm font-medium whitespace-nowrap transition-colors border-b-2"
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

            {/* Right: Language Switcher (EN | ID) + Account + Mobile Menu */}
            <div className="flex items-center justify-end gap-2 min-w-0">
              <div
                role="group"
                aria-label="Language selector"
                className={`inline-flex items-center border text-[10px] font-mono uppercase shrink-0 ${
                  isHoldingDark
                    ? "bg-[#141820] border-[#262D3B]"
                    : "bg-white"
                }`}
                style={isHoldingDark ? undefined : { borderColor: theme.border }}
              >
                {(["en", "id"] as const).map((lang) => {
                  const isActiveLang = locale === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLocale(lang)}
                      aria-pressed={isActiveLang}
                      className={`px-2 py-1.5 transition-colors cursor-pointer ${
                        isActiveLang
                          ? isHoldingDark
                            ? "bg-[#C8A252] text-[#0B0D11] font-semibold"
                            : "text-white font-semibold"
                          : isHoldingDark
                            ? "text-[#9AA4B2] hover:text-[#F2ECE1]"
                            : "hover:bg-black/5"
                      }`}
                      style={
                        isActiveLang && !isHoldingDark
                          ? { backgroundColor: theme.ink }
                          : !isActiveLang && !isHoldingDark
                            ? { color: theme.muted }
                            : undefined
                      }
                    >
                      {lang.toUpperCase()}
                    </button>
                  );
                })}
              </div>

              {user ? (
                <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                  <Link
                    href="/login"
                    className={`inline-flex items-center gap-2 px-2.5 py-1 border text-xs max-w-[205px] transition-colors ${
                      isHoldingDark
                        ? "bg-[#141820] border-[#262D3B] text-[#F2ECE1] hover:border-[#C8A252]"
                        : "bg-white hover:border-black"
                    }`}
                    style={isHoldingDark ? undefined : { borderColor: theme.border }}
                  >
                    <span className="font-medium truncate">
                      {user.display_name}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-mono uppercase border ${
                        roleBadgeMap[user.role] ?? roleBadgeMap.customer
                      }`}
                    >
                      {user.role}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={signingOut}
                    title={t.nav.signOut}
                    className={`p-1.5 border cursor-pointer transition-colors ${
                      isHoldingDark
                        ? "bg-[#141820] border-[#262D3B] text-[#9AA4B2] hover:border-[#C8A252] hover:text-[#F2ECE1]"
                        : "bg-white hover:border-black"
                    }`}
                    style={
                      isHoldingDark
                        ? undefined
                        : { borderColor: theme.border, color: theme.muted }
                    }
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  className={`hidden md:inline-flex items-center px-3 py-1.5 border text-xs font-mono uppercase tracking-wider transition-colors whitespace-nowrap ${
                    isHoldingDark
                      ? "border-[#C8A252] text-[#E5C57B] hover:bg-[#C8A252] hover:text-[#0B0D11]"
                      : "hover:bg-black hover:text-white"
                  }`}
                  style={
                    isHoldingDark
                      ? undefined
                      : { borderColor: theme.ink, color: theme.ink }
                  }
                >
                  {t.nav.signIn}
                </Link>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label={t.nav.toggleNav}
                className={`lg:hidden p-2 border ${
                  isHoldingDark
                    ? "bg-[#141820] border-[#262D3B] text-[#F2ECE1]"
                    : "bg-white"
                }`}
                style={
                  isHoldingDark
                    ? undefined
                    : { borderColor: theme.border, color: theme.ink }
                }
              >
                {mobileOpen ? (
                  <X className="w-5 h-5" />
                ) : (
                  <Menu className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Drawer (Sub-tabs + Full 9-Brand Sector Directory, Animated) */}
          <div
            aria-hidden={!mobileOpen}
            className={`lg:hidden grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              mobileOpen
                ? "grid-rows-[1fr] opacity-100 border-t"
                : "grid-rows-[0fr] opacity-0 pointer-events-none"
            }`}
            style={{
              backgroundColor: isHoldingDark ? "#101319" : theme.bg,
              borderColor: mobileOpen
                ? isHoldingDark
                  ? "#262D3B"
                  : theme.border
                : "transparent",
            }}
          >
            <div className="overflow-hidden">
              <div className="max-h-[80vh] overflow-y-auto px-4 py-4 space-y-4">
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
                        tabIndex={mobileOpen ? undefined : -1}
                        onClick={() => setMobileOpen(false)}
                        className="px-3 py-2 text-sm font-medium border-l-2"
                        style={{
                          borderColor: active ? theme.accent : "transparent",
                          backgroundColor: active
                            ? isHoldingDark
                              ? "#191F29"
                              : "#FFFFFF"
                            : "transparent",
                          color: active ? theme.ink : theme.muted,
                        }}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </div>

                <div
                  className="border-t pt-3 rounded-sm"
                  style={{
                    borderColor: isHoldingDark ? "#262D3B" : theme.border,
                    backgroundColor: isHoldingDark ? "#101319" : theme.headerBg,
                  }}
                >
                  {renderSidebarContents(() => setMobileOpen(false), !mobileOpen)}
                </div>

                {typeof consolidatedCash === "number" && (
                  <div
                    className={`px-3 py-2 border flex items-center justify-between text-xs font-mono ${
                      isHoldingDark
                        ? "bg-[#141820] border-[#262D3B] text-[#F2ECE1]"
                        : "bg-white"
                    }`}
                    style={isHoldingDark ? undefined : { borderColor: theme.border }}
                  >
                    <span style={{ color: theme.muted }}>{t.nav.groupCash}</span>
                    <span className="font-semibold tabular-nums">
                      {fmtUsd(consolidatedCash, 0)}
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
                      tabIndex={mobileOpen ? undefined : -1}
                      onClick={() => setMobileOpen(false)}
                    >
                      <div className="font-medium">{user.display_name}</div>
                      <div
                        className="font-mono uppercase"
                        style={{ color: theme.muted }}
                      >
                        {user.role} · {t.nav.accountSuffix}
                      </div>
                    </Link>
                    <button
                      type="button"
                      tabIndex={mobileOpen ? undefined : -1}
                      onClick={handleSignOut}
                      disabled={signingOut}
                      className={`px-2.5 py-1 border ${
                        isHoldingDark
                          ? "bg-[#141820] border-[#262D3B] text-[#F2ECE1]"
                          : "bg-white"
                      }`}
                      style={isHoldingDark ? undefined : { borderColor: theme.border }}
                    >
                      {t.nav.signOut}
                    </button>
                  </div>
                ) : (
                  <Link
                    href="/login"
                    tabIndex={mobileOpen ? undefined : -1}
                    onClick={() => setMobileOpen(false)}
                    className="block w-full text-center px-3 py-2 text-xs font-mono uppercase tracking-wider font-semibold"
                    style={{
                      backgroundColor: isHoldingDark ? "#C8A252" : theme.ink,
                      color: isHoldingDark ? "#0B0D11" : "#FFFFFF",
                    }}
                  >
                    {t.nav.signInRegister}
                  </Link>
                )}
              </div>
            </div>
          </div>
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
                ? `${activeMeta.brand_name.toUpperCase()} · ${t.nav.partOfHolding}`
                : t.nav.holdingFooterDesc}
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono">
              {typeof consolidatedCash === "number" && (
                <div
                  className={`inline-flex items-center gap-2 px-2.5 py-1 border tabular-nums ${
                    isHoldingDark ? "bg-[#141820]" : "bg-white"
                  }`}
                  style={{ borderColor: theme.border, color: theme.ink }}
                >
                  <span style={{ color: theme.muted }}>{t.nav.groupCash}</span>
                  <span className="font-semibold">
                    {fmtUsd(consolidatedCash, 0)}
                  </span>
                </div>
              )}
              <div
                className={`inline-flex items-center gap-2 px-2.5 py-1 border tabular-nums ${
                  isHoldingDark ? "bg-[#141820]" : "bg-white"
                }`}
                style={{ borderColor: theme.border, color: theme.ink }}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: clock?.is_running
                      ? isHoldingDark
                        ? "#34D399"
                        : "#235E45"
                      : theme.accent,
                  }}
                />
                <span>
                  {t.nav.dayPrefix} {String(clock?.current_sim_day ?? 0).padStart(3, "0")} ·{" "}
                  {clock?.sim_date ? fmtDate(clock.sim_date) : "2026-01-01"} ·{" "}
                  {clock?.is_running ? t.nav.running : t.nav.paused}
                </span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

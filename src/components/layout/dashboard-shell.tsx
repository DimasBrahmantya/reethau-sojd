"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  ChevronsUpDown,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { ReethauLogo } from "@/components/brand/reethau-logo";
import { isAdminRole } from "@/lib/auth/roles";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";
import {
  getAccessibleModules,
  getModuleDefinition,
  type AppModuleDefinition,
  type AppModuleId,
  type ModuleNavItem,
} from "@/lib/modules/registry";
import { cn } from "@/lib/utils/cn";
import type { AuthenticatedUser } from "@/types/domain";

const SIDEBAR_STORAGE_KEY = "sojd_sidebar_collapsed";
const SIDEBAR_EVENT = "sojd-sidebar-change";

function subscribeSidebarState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

function toggleSidebarCollapsed(current: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, current ? "0" : "1");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  } catch {
    // ignore storage errors
  }
}

interface DashboardShellProps {
  user: AuthenticatedUser;
  activeModule?: AppModuleId;
  children: React.ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ModuleSwitcherProps {
  activeModule: AppModuleDefinition;
  modules: AppModuleDefinition[];
  collapsed?: boolean;
  variant?: "sidebar" | "topbar";
}

function ModuleSwitcher({
  activeModule,
  modules,
  collapsed = false,
  variant = "sidebar",
}: ModuleSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (modules.length <= 1) {
    return null;
  }

  const ActiveIcon = activeModule.icon;

  if (variant === "topbar") {
    return (
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
        >
          <ActiveIcon className="h-3.5 w-3.5 text-primary" />
          <span>{activeModule.shortName}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 text-muted-foreground" />
        </button>

        {open && (
          <div
            role="menu"
            className="absolute left-0 z-50 mt-1.5 w-60 rounded-xl border border-border bg-card p-1.5 shadow-lg"
          >
            <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
              Pindah Modul
            </p>
            <div className="space-y-0.5">
              {modules.map((mod) => {
                const Icon = mod.icon;
                const isCurrent = mod.id === activeModule.id;
                return (
                  <Link
                    key={mod.id}
                    href={mod.entryHref}
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                      isCurrent
                        ? "bg-brand-soft font-semibold text-brand-text"
                        : "text-foreground hover:bg-secondary"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{mod.name}</p>
                      <p className="truncate text-[11px] font-normal text-muted-foreground">
                        {mod.sidebarSubtitle}
                      </p>
                    </div>
                    {isCurrent && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </Link>
                );
              })}
            </div>
            <div className="mt-1 border-t border-border pt-1">
              <Link
                href="/portal"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Portal Modul
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={cn("relative", collapsed ? "px-2.5 pt-3" : "px-4 pt-3")}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={
          collapsed
            ? `Modul aktif: ${activeModule.name} (Klik untuk ganti modul)`
            : "Ganti modul aktif"
        }
        className={cn(
          "flex w-full cursor-pointer items-center rounded-lg border border-white/15 bg-white/8 text-left text-white transition-colors hover:bg-white/14",
          collapsed
            ? "h-10 justify-center px-0"
            : "gap-2.5 px-3 py-2"
        )}
      >
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-white">
          <ActiveIcon className="h-3.5 w-3.5" />
        </span>
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium tracking-wider text-brand-muted uppercase">
                Modul Aktif
              </p>
              <p className="truncate text-xs font-semibold leading-tight text-white">
                {activeModule.name}
              </p>
            </div>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-white/65" />
          </>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className={cn(
            "absolute z-50 rounded-xl border border-border bg-card p-1.5 text-foreground shadow-xl",
            collapsed
              ? "top-3 left-[calc(100%+6px)] w-60"
              : "top-[calc(100%+6px)] right-4 left-4"
          )}
        >
          <p className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            Pindah Modul
          </p>
          <div className="space-y-0.5">
            {modules.map((mod) => {
              const Icon = mod.icon;
              const isCurrent = mod.id === activeModule.id;
              return (
                <Link
                  key={mod.id}
                  href={mod.entryHref}
                  role="menuitem"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs transition-colors",
                    isCurrent
                      ? "bg-brand-soft font-semibold text-brand-text"
                      : "text-foreground hover:bg-secondary"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{mod.name}</p>
                    <p className="truncate text-[11px] font-normal text-muted-foreground">
                      {mod.sidebarSubtitle}
                    </p>
                  </div>
                  {isCurrent && <Check className="h-3.5 w-3.5 shrink-0" />}
                </Link>
              );
            })}
          </div>
          <div className="mt-1 border-t border-border pt-1">
            <Link
              href="/portal"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Portal Modul
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function DashboardShell({
  user,
  activeModule = "so-jd",
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const isAdmin = isAdminRole(user.role);
  const collapsed = useSyncExternalStore(
    subscribeSidebarState,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );

  const accessibleModules = getAccessibleModules(user);
  const currentModule = getModuleDefinition(activeModule);
  const navGroups = currentModule.getNavGroups(user);
  const allNavItems = navGroups.flatMap((group) => group.items);
  const roleLabel = currentModule.getUserRoleBadge(user);
  const initials = getInitials(user.fullName);

  function isNavActive(item: ModuleNavItem) {
    if (!item.implemented) return false;
    if (item.href === "/" || item.href === "/hc") {
      return pathname === item.href;
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }

  function renderSidebarItem(item: ModuleNavItem) {
    const Icon = item.icon;
    const isActive = isNavActive(item);

    if (!item.implemented) {
      return (
        <div
          key={item.href}
          aria-disabled="true"
          title={
            item.comingSoonLabel
              ? `${item.label} — Tersedia pada ${item.comingSoonLabel}`
              : "Akan tersedia pada fase berikutnya"
          }
          className={cn(
            "flex h-10 cursor-not-allowed items-center rounded-lg text-sm font-medium text-brand-soft/65",
            collapsed ? "justify-center px-0" : "gap-2.5 px-3.5"
          )}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {!collapsed && (
            <>
              <span className="truncate">{item.label}</span>
              {item.comingSoonLabel && (
                <span className="ml-auto rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-muted">
                  {item.comingSoonLabel}
                </span>
              )}
            </>
          )}
        </div>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={hoveredHref === item.href ? true : undefined}
        onMouseEnter={() => setHoveredHref(item.href)}
        onFocus={() => setHoveredHref(item.href)}
        title={collapsed ? item.label : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={cn(
          "flex h-10 items-center rounded-lg text-sm font-medium whitespace-nowrap transition-colors",
          collapsed ? "justify-center px-0" : "gap-2.5 px-3.5",
          isActive
            ? "border border-brand-accent/40 bg-primary text-white"
            : "text-brand-soft hover:bg-white/8 hover:text-white"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  }

  function renderTabletNavItem(item: ModuleNavItem) {
    const isActive = isNavActive(item);

    if (!item.implemented) {
      return (
        <span
          key={item.href}
          aria-disabled="true"
          title={
            item.comingSoonLabel
              ? `${item.label} — Tersedia pada ${item.comingSoonLabel}`
              : "Akan tersedia pada fase berikutnya"
          }
          className="cursor-not-allowed px-2 py-1 text-xs font-medium text-slate-400 whitespace-nowrap"
        >
          {item.shortLabel}
        </span>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={hoveredHref === item.href ? true : undefined}
        onMouseEnter={() => setHoveredHref(item.href)}
        onFocus={() => setHoveredHref(item.href)}
        className={cn(
          "rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors",
          isActive
            ? "bg-brand-soft text-brand-text"
            : "text-slate-600 hover:bg-secondary hover:text-foreground"
        )}
      >
        {item.shortLabel}
      </Link>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background xl:flex-row">
      {/* Desktop Sidebar — collapsible 248px / 72px #004F2A */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-brand-darker bg-brand-dark text-white transition-[width] duration-200 ease-out xl:sticky xl:top-0 xl:flex xl:h-screen",
          collapsed ? "w-[72px]" : "w-[248px]"
        )}
      >
        {/* Brand Lockup + Collapse Toggle */}
        <div
          className={cn(
            "flex h-[70px] items-center",
            collapsed ? "justify-center px-2" : "justify-between gap-2 px-4"
          )}
        >
          <Link
            href={currentModule.entryHref}
            title={BRANDING_DEFAULTS.companyName}
            className={cn(
              "flex min-w-0 items-center transition-opacity hover:opacity-95",
              collapsed ? "justify-center" : "gap-2.5 pl-1"
            )}
          >
            <ReethauLogo
              className={collapsed ? "h-6 w-auto" : "h-8 w-auto"}
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold leading-tight text-white">
                  {currentModule.sidebarSubtitle}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-brand-muted">
                  {BRANDING_DEFAULTS.companyName}
                </p>
              </div>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={() => toggleSidebarCollapsed(collapsed)}
              title="Ciutkan sidebar"
              aria-label="Ciutkan sidebar"
              className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-white/55 transition-colors hover:bg-white/10 hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="h-px w-full bg-white/13" />

        {/* Dropdown Module Switcher (only shown if user has > 1 module) */}
        <ModuleSwitcher
          activeModule={currentModule}
          modules={accessibleModules}
          collapsed={collapsed}
          variant="sidebar"
        />

        {/* Navigation Groups */}
        <nav
          className={cn(
            "flex flex-1 flex-col overflow-y-auto py-4",
            collapsed ? "px-2.5" : "px-4"
          )}
        >
          {collapsed && (
            <button
              type="button"
              onClick={() => toggleSidebarCollapsed(collapsed)}
              title="Perluas sidebar"
              aria-label="Perluas sidebar"
              className="mb-3 flex h-9 w-full cursor-pointer items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {navGroups.map((group, groupIndex) => (
            <div key={group.title} className={groupIndex > 0 ? "mt-6" : undefined}>
              {groupIndex > 0 && collapsed ? (
                <div className="my-3 h-px bg-white/12" />
              ) : (
                !collapsed && (
                  <p className="px-1 pb-2 text-[11px] font-semibold tracking-wider text-brand-muted uppercase">
                    {group.title}
                  </p>
                )
              )}
              <div className="flex flex-col gap-1.5">
                {group.items.map(renderSidebarItem)}
              </div>
            </div>
          ))}
        </nav>

        {/* User Footer — Calm, compact corporate profile bar */}
        <div className="border-t border-white/10 p-3">
          <div
            className={cn(
              "flex items-center",
              collapsed ? "flex-col gap-2" : "gap-1.5"
            )}
          >
            <Link
              href="/profile"
              title={`${user.fullName} — Buka profil akun`}
              className={cn(
                "flex items-center rounded-lg transition-colors hover:bg-white/8",
                collapsed
                  ? "h-9 w-9 justify-center"
                  : "min-w-0 flex-1 gap-2.5 px-2 py-2"
              )}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/14 text-xs font-semibold tracking-wide text-white ring-1 ring-white/15">
                {initials}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium leading-tight text-white">
                    {user.fullName}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-normal text-white/60">
                    {roleLabel}
                  </p>
                </div>
              )}
            </Link>

            <form action={logoutAction} className="shrink-0">
              <button
                type="submit"
                title="Keluar"
                aria-label="Keluar"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      {/* Tablet & Mobile Top Navigation Bar — 66px #FFFFFF */}
      <header className="sticky top-0 z-30 flex min-h-[66px] flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 sm:px-6 xl:hidden">
        <div className="flex items-center gap-2.5">
          <Link href={currentModule.entryHref} className="flex items-center gap-2.5">
            <ReethauLogo className="h-8 w-auto" />
            <span className="font-display text-[15px] font-bold tracking-tight text-foreground">
              {BRANDING_DEFAULTS.companyName}{" "}
              <span className="hidden font-sans text-xs font-medium text-muted-foreground sm:inline">
                · {currentModule.shortName}
              </span>
            </span>
          </Link>
          <ModuleSwitcher
            activeModule={currentModule}
            modules={accessibleModules}
            variant="topbar"
          />
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto">
          {allNavItems.map(renderTabletNavItem)}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/profile"
            className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
          >
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white",
                isAdmin ? "bg-primary" : "bg-slate-600"
              )}
            >
              {initials}
            </span>
            <span className="hidden max-w-[120px] truncate sm:inline">
              {user.fullName}
            </span>
          </Link>

          <form action={logoutAction}>
            <button
              type="submit"
              title="Keluar"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-secondary hover:text-foreground"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </form>
        </div>
      </header>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="flex flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}

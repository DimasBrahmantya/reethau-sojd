"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  Building2,
  Download,
  FileText,
  GitFork,
  LayoutDashboard,
  LogOut,
  Users,
} from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { ReethauLogo } from "@/components/brand/reethau-logo";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";
import { cn } from "@/lib/utils/cn";
import type { AuthenticatedUser } from "@/types/domain";

interface DashboardShellProps {
  user: AuthenticatedUser;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  implemented: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function DashboardShell({ user, children }: DashboardShellProps) {
  const pathname = usePathname();
  const isAdmin = user.role === "admin";

  const mainNavItems: NavItem[] = isAdmin
    ? [
        { href: "/", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard, implemented: true },
        { href: "/departments", label: "Divisi", shortLabel: "Divisi", icon: Building2, implemented: true },
        { href: "/positions", label: "Jabatan & Pemegang", shortLabel: "Jabatan", icon: Briefcase, implemented: true },
        { href: "/org-chart", label: "Bagan SO", shortLabel: "Bagan SO", icon: GitFork, implemented: true },
        { href: "/job-descriptions", label: "Job Description", shortLabel: "JD", icon: FileText, implemented: true },
        { href: "/export", label: "Export Dokumen", shortLabel: "Export", icon: Download, implemented: true },
      ]
    : [
        { href: "/", label: "Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard, implemented: true },
        { href: "/org-chart", label: "Bagan SO", shortLabel: "Bagan SO", icon: GitFork, implemented: true },
        { href: "/job-descriptions", label: "Job Description Aktif", shortLabel: "JD Aktif", icon: FileText, implemented: true },
        { href: "/export", label: "Export Dokumen", shortLabel: "Export", icon: Download, implemented: true },
      ];

  const adminNavItems: NavItem[] = isAdmin
    ? [{ href: "/users", label: "User & Role", shortLabel: "User", icon: Users, implemented: true }]
    : [];

  const allNavItems = [...mainNavItems, ...adminNavItems];
  const initials = getInitials(user.fullName);

  function isNavActive(item: NavItem) {
    return (
      item.implemented &&
      (item.href === "/" ? pathname === "/" : pathname.startsWith(item.href))
    );
  }

  function renderSidebarItem(item: NavItem) {
    const Icon = item.icon;
    const isActive = isNavActive(item);

    if (!item.implemented) {
      return (
        <div
          key={item.href}
          aria-disabled="true"
          title="Akan tersedia pada fase berikutnya"
          className="flex h-10 cursor-not-allowed items-center gap-2.5 rounded-lg px-3.5 text-sm font-medium text-brand-soft/75"
        >
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </div>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "flex h-10 items-center gap-2.5 rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors",
          isActive
            ? "border border-brand-accent/40 bg-primary text-white"
            : "text-brand-soft hover:bg-white/8 hover:text-white"
        )}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  }

  function renderTabletNavItem(item: NavItem) {
    const isActive = isNavActive(item);

    if (!item.implemented) {
      return (
        <span
          key={item.href}
          aria-disabled="true"
          title="Akan tersedia pada fase berikutnya"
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
      {/* Desktop Sidebar — 248px #004D2B per docs/design.md §3.1 */}
      <aside className="hidden w-[248px] shrink-0 flex-col border-r border-brand-darker bg-brand-dark text-white xl:sticky xl:top-0 xl:flex xl:h-screen">
        {/* Brand Lockup — 70px aligned with Topbar, transparent logo directly on #004D2B */}
        <Link
          href="/"
          className="flex h-[70px] items-center gap-3 px-5 transition-opacity hover:opacity-95"
        >
          <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center">
            <ReethauLogo className="h-[38px] w-[33px]" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-white">
              {BRANDING_DEFAULTS.companyName}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-brand-muted">
              {BRANDING_DEFAULTS.appSubtitle}
            </p>
          </div>
        </Link>

        <div className="h-px w-full bg-white/13" />

        {/* Navigation Groups */}
        <nav className="flex flex-1 flex-col overflow-y-auto px-4 py-4">
          <p className="px-1 pb-2 text-[11px] font-semibold tracking-wider text-brand-muted uppercase">
            MENU UTAMA
          </p>
          <div className="flex flex-col gap-1.5">
            {mainNavItems.map(renderSidebarItem)}
          </div>

          {adminNavItems.length > 0 && (
            <>
              <p className="mt-6 px-1 pb-2 text-[11px] font-semibold tracking-wider text-brand-muted uppercase">
                ADMINISTRASI
              </p>
              <div className="flex flex-col gap-1.5">
                {adminNavItems.map(renderSidebarItem)}
              </div>
            </>
          )}
        </nav>

        {/* User Footer — Calm, compact corporate profile bar */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-1.5">
            <Link
              href="/profile"
              title="Buka profil akun"
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-white/8"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/14 text-xs font-semibold tracking-wide text-white ring-1 ring-white/15">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium leading-tight text-white">
                  {user.fullName}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-normal text-white/60">
                  {isAdmin ? "Administrator" : "Pengguna"}
                </p>
              </div>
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

      {/* Tablet & Mobile Top Navigation Bar — 66px #FFFFFF per docs/design.md §3.2 */}
      <header className="sticky top-0 z-30 flex min-h-[66px] flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 sm:px-6 xl:hidden">
        <Link href="/" className="flex items-center gap-2.5">
          <ReethauLogo className="h-8 w-7" />
          <span className="font-display text-[15px] font-bold tracking-tight text-foreground">
            {BRANDING_DEFAULTS.companyName}{" "}
            <span className="hidden font-sans text-xs font-medium text-muted-foreground sm:inline">
              · SO &amp; JD
            </span>
          </span>
        </Link>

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

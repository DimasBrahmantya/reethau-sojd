import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, LogOut } from "lucide-react";
import { logoutAction } from "@/actions/auth";
import { ReethauLogo } from "@/components/brand/reethau-logo";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";
import { getAccessibleModules } from "@/lib/modules/registry";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default async function PortalPage() {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    throw err;
  }

  const accessibleModules = getAccessibleModules(user);

  // Non-HC users (only 1 module) go straight to their module without seeing the portal
  if (accessibleModules.length <= 1) {
    redirect(accessibleModules[0]?.entryHref ?? "/");
  }

  const initials = getInitials(user.fullName);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Top Bar */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-[70px] w-full max-w-5xl items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <ReethauLogo className="h-8 w-auto" />
            <div>
              <p className="font-display text-sm font-bold leading-tight text-foreground">
                {BRANDING_DEFAULTS.companyName}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Portal Aplikasi Internal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/profile"
              className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-white">
                {initials}
              </span>
              <span className="hidden sm:inline">{user.fullName}</span>
            </Link>

            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-secondary hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-12">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Selamat Datang, {user.fullName}
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Pilih Modul Kerja
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Akun Anda memiliki akses ke beberapa modul. Anda juga dapat
            berpindah modul kapan saja melalui dropdown di bagian atas sidebar.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {accessibleModules.map((mod) => {
            const Icon = mod.icon;
            const roleBadge = mod.getUserRoleBadge(user);

            return (
              <Link
                key={mod.id}
                href={mod.entryHref}
                className="group relative flex flex-col justify-between rounded-2xl border border-border bg-card p-6 transition-all hover:border-primary/50 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-primary transition-colors group-hover:bg-primary group-hover:text-white">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="inline-flex items-center rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                      {roleBadge}
                    </span>
                  </div>

                  <h2 className="mt-5 font-display text-lg font-bold text-foreground">
                    {mod.name}
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                    {mod.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-1.5 text-sm font-semibold text-primary">
                  <span>Masuk ke {mod.name}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}

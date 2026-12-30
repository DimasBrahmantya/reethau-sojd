import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  FileSpreadsheet,
  LineChart,
  ListChecks,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PageTopbar } from "@/components/layout/page-topbar";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import {
  getEffectiveHcRole,
  getHcRoleBadgeClass,
  getHcRoleLabel,
  isSuperadmin,
} from "@/lib/auth/roles";

const UPCOMING_PHASES = [
  {
    phase: "Fase 2",
    title: "Annual Planning & Threshold KPI",
    description:
      "Penyusunan Planning Year, HC Strategy, Objectives, Workstreams, Program Proposal, KPI bulanan/tahunan, dan Lock Baseline.",
    icon: CalendarRange,
  },
  {
    phase: "Fase 3",
    title: "Pelaksanaan Aktivitas, Bukti & Validasi",
    description:
      "Update progres PIC, input realisasi biaya per aktivitas, upload bukti kerja (foto/PDF/Excel), serta antrean validasi Supervisor/HC Head.",
    icon: ListChecks,
  },
  {
    phase: "Fase 4",
    title: "Monthly/Quarterly Review & Dashboard",
    description:
      "Konsolidasi KPI otomatis (On Track / At Risk / Critical), Recovery Action, Escalation ke HC Head, dan dashboard eksekutif HC.",
    icon: LineChart,
  },
  {
    phase: "Fase 5",
    title: "Export Laporan Resmi HC",
    description:
      "Export Annual Work Plan serta Laporan Review Bulanan & Kuartalan ke PDF dan Excel (XLSX).",
    icon: FileSpreadsheet,
  },
];

export default async function HcDashboardPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const effectiveHcRole = getEffectiveHcRole(user.role, user.hcRole);
  const showUserLink = isSuperadmin(user.role);

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Annual HC Dashboard"
        subtitle="HC Annual Work Plan, Execution & Monitoring — PT Reethau Cipta Energi"
        actions={
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${getHcRoleBadgeClass(effectiveHcRole)}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {isSuperadmin(user.role)
                ? "Superadmin · HC Head"
                : getHcRoleLabel(effectiveHcRole)}
            </span>
            {showUserLink && (
              <Link
                href="/users"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Users className="h-3.5 w-3.5" />
                Kelola Anggota HC
              </Link>
            )}
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        {/* Phase 1 Status Banner */}
        <section className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-text">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Fase 1 Aktif — Pondasi Modul HC Siap
              </div>
              <h2 className="font-display text-lg font-bold text-foreground">
                Ruang Kerja HC Planning &amp; Monitoring Terisolasi
              </h2>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Skema database HC, kebijakan keamanan RLS, bucket bukti kerja
                privat, manajemen akses anggota HC, dan navigasi lintas modul
                telah aktif. Ringkasan KPI, progres workstream, dan serapan
                anggaran akan tampil otomatis pada halaman ini mulai Fase 2–4.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-2.5 text-xs text-muted-foreground">
              <CheckSquare className="h-4 w-4 text-primary" />
              <span>Akses terverifikasi di server &amp; RLS</span>
            </div>
          </div>
        </section>

        {/* Roadmap Cards */}
        <section className="space-y-3">
          <h3 className="font-display text-sm font-bold tracking-wide text-muted-foreground uppercase">
            Tahapan Fitur Modul HC Berikutnya
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {UPCOMING_PHASES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.phase}
                  className="rounded-xl border border-border bg-card p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-primary">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground">
                      {item.phase}
                    </span>
                  </div>
                  <h4 className="mt-3.5 font-display text-sm font-bold text-foreground">
                    {item.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

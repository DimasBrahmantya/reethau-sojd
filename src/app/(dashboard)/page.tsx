import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardCheck, Download, FileText, GitFork } from "lucide-react";
import { requireSession } from "@/lib/auth/guard";
import {
  canApproveSoJd,
  getDefaultHomePath,
  isAdminRole,
} from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { PageTopbar } from "@/components/layout/page-topbar";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";

export default async function DashboardPage() {
  const user = await requireSession();
  const defaultHome = getDefaultHomePath(user.role, user.hcRole);
  if (defaultHome !== "/") {
    redirect(defaultHome);
  }
  const isAdmin = isAdminRole(user.role);
  const canApprove = canApproveSoJd(user.role);
  const supabase = await createClient();

  const [departmentsRes, positionsRes, employeesRes, jdsRes] =
    await Promise.all([
      supabase
        .from("departments")
        .select("id, name")
        .order("name", { ascending: true }),
      supabase.from("positions").select("id, department_id"),
      supabase.from("employees").select("id, position_id"),
      supabase.from("job_descriptions").select("id, position_id, status"),
    ]);

  const departments = departmentsRes.data ?? [];
  const positions = positionsRes.data ?? [];
  const employees = employeesRes.data ?? [];
  const jds = jdsRes.data ?? [];

  const filledPositionIds = new Set(employees.map((e) => e.position_id));
  const activeJdPositionIds = new Set(
    jds.filter((j) => j.status === "active").map((j) => j.position_id)
  );
  const draftJdCount = jds.filter((j) => j.status === "draft").length;

  const totalDepartments = departments.length;
  const totalPositions = positions.length;
  const filledPositions = positions.filter((p) =>
    filledPositionIds.has(p.id)
  ).length;
  const vacantPositions = totalPositions - filledPositions;
  const activeJdCount = activeJdPositionIds.size;
  const coveragePct =
    totalPositions > 0 ? Math.round((activeJdCount / totalPositions) * 100) : 0;

  const departmentSummary = departments.map((dept) => {
    const deptPositions = positions.filter((p) => p.department_id === dept.id);
    const total = deptPositions.length;
    const filled = deptPositions.filter((p) =>
      filledPositionIds.has(p.id)
    ).length;
    const vacant = total - filled;
    const active = deptPositions.filter((p) =>
      activeJdPositionIds.has(p.id)
    ).length;
    return { id: dept.id, name: dept.name, total, filled, vacant, active };
  });

  const quickCards = [
    {
      title: isAdmin
        ? "Bagan Struktur Organisasi"
        : "Lihat Bagan Struktur Organisasi",
      description:
        "Lihat hierarki otomatis, zoom, pan, dan klik kotak jabatan untuk membuka Job Description.",
      linkText: "Buka Bagan SO",
      href: "/org-chart",
      icon: GitFork,
      comingSoon: false,
    },
    {
      title: isAdmin ? "Kelola Job Description" : "Lihat Job Description Aktif",
      description: isAdmin
        ? "Buat draft baru, publish versi aktif, dan telusuri riwayat versi JD per jabatan."
        : "Baca tujuan jabatan, tanggung jawab, wewenang, dan kualifikasi dari seluruh JD aktif.",
      linkText: isAdmin ? "Buka Job Description" : "Buka Daftar JD",
      href: "/job-descriptions",
      icon: FileText,
      comingSoon: false,
    },
    {
      title: canApprove
        ? "Approval Pengajuan SO / JD"
        : "Ajukan Perubahan SO / JD",
      description: canApprove
        ? "Tinjau, setujui, atau tolak usulan perubahan Struktur Organisasi dan Job Description."
        : "Ajukan usulan perubahan Struktur Organisasi atau Job Description dan pantau status persetujuannya.",
      linkText: canApprove ? "Buka Menu Approval" : "Buka Menu Pengajuan",
      href: "/approvals",
      icon: ClipboardCheck,
      comingSoon: false,
    },
    {
      title: isAdmin
        ? "Export Dokumen Siap Cetak"
        : "Export SO & JD Siap Cetak",
      description:
        "Pratinjau A4 (SO Landscape & JD Portrait) lengkap header perusahaan dan area tanda tangan.",
      linkText: "Buka Halaman Export",
      href: "/export",
      icon: Download,
      comingSoon: false,
    },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Dashboard"
        subtitle={`Ringkasan Struktur Organisasi & Job Description ${BRANDING_DEFAULTS.companyName}`}
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        {/* KPI Row — 3 equal cards + Dark Action Card per docs/design.md §5.2 */}
        {isAdmin ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_2.12fr]">
            <div className="flex min-h-[132px] flex-col justify-between rounded-xl border border-border bg-card p-5">
              <p className="text-[13px] font-medium text-muted-foreground">
                Total Divisi
              </p>
              <p className="mt-2 font-display text-[34px] font-bold leading-none tracking-tight text-foreground">
                {totalDepartments}
              </p>
              <p className="mt-2 text-xs font-medium text-primary">
                Termasuk divisi Direksi
              </p>
            </div>

            <div className="flex min-h-[132px] flex-col justify-between rounded-xl border border-border bg-card p-5">
              <p className="text-[13px] font-medium text-muted-foreground">
                Total Jabatan
              </p>
              <p className="mt-2 font-display text-[34px] font-bold leading-none tracking-tight text-foreground">
                {totalPositions}
              </p>
              <p className="mt-2 text-xs font-medium text-warning">
                {filledPositions} terisi · {vacantPositions} posisi Kosong
              </p>
            </div>

            <div className="flex min-h-[132px] flex-col justify-between rounded-xl border border-border bg-card p-5">
              <p className="text-[13px] font-medium text-muted-foreground">
                Job Description Aktif
              </p>
              <p className="mt-2 font-display text-[34px] font-bold leading-none tracking-tight text-primary">
                {activeJdCount}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {coveragePct}% cakupan jabatan aktif
              </p>
            </div>

            {/* Dark Green Action Card per docs/design.md §5.2 */}
            <div className="relative overflow-hidden rounded-xl border border-primary bg-brand-dark p-5 text-white sm:col-span-2 lg:col-span-1">
              <svg
                aria-hidden="true"
                viewBox="0 0 84 72"
                className="pointer-events-none absolute top-0 right-0 h-[72px] w-[84px] opacity-[0.22]"
              >
                <polygon points="0,0 84,0 42,72" fill="var(--brand-secondary)" />
              </svg>
              <div className="relative z-10">
                <p className="text-[11px] font-semibold tracking-wider text-brand-muted uppercase">
                  PERLU TINDAKAN ADMIN
                </p>
                <p className="mt-1.5 font-display text-[20px] font-bold leading-snug text-white">
                  {draftJdCount} Draft JD · {vacantPositions} Posisi Kosong
                </p>
                <p className="mt-1 text-xs text-brand-soft/90">
                  Tinjau draft Job Description yang menunggu publikasi atau
                  lengkapi pemegang pada jabatan kosong.
                </p>
                <Link
                  href="/job-descriptions"
                  className="mt-3 inline-flex h-[30px] items-center rounded-md bg-brand-accent px-3 text-xs font-semibold text-brand-dark transition-opacity hover:opacity-90"
                >
                  Tinjau &amp; Publish Draft JD
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            <div className="flex min-h-[136px] flex-col justify-between rounded-xl border border-border bg-card p-6">
              <p className="text-[13px] font-medium text-muted-foreground">
                Total Divisi
              </p>
              <p className="mt-2 font-display text-[36px] font-bold leading-none tracking-tight text-foreground">
                {totalDepartments}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Struktur organisasi aktif
              </p>
            </div>

            <div className="flex min-h-[136px] flex-col justify-between rounded-xl border border-border bg-card p-6">
              <p className="text-[13px] font-medium text-muted-foreground">
                Total Jabatan
              </p>
              <p className="mt-2 font-display text-[36px] font-bold leading-none tracking-tight text-foreground">
                {totalPositions}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {filledPositions} terisi · {vacantPositions} posisi Kosong
              </p>
            </div>

            <div className="flex min-h-[136px] flex-col justify-between rounded-xl border border-border bg-card p-6">
              <p className="text-[13px] font-medium text-muted-foreground">
                Job Description Aktif
              </p>
              <p className="mt-2 font-display text-[36px] font-bold leading-none tracking-tight text-primary">
                {activeJdCount}
              </p>
              <p className="mt-2 text-xs font-medium text-primary">
                Hanya versi aktif yang tampil untuk User
              </p>
            </div>
          </div>
        )}

        {/* Quick Access Section */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            {isAdmin && (
              <svg
                aria-hidden="true"
                viewBox="0 0 22 19"
                className="h-[15px] w-[18px] shrink-0"
              >
                <polygon points="0,0 22,0 11,19" fill="var(--brand-accent)" />
              </svg>
            )}
            <h2 className="font-display text-[16px] font-bold text-foreground">
              {isAdmin ? "Akses Cepat" : "Akses Cepat User"}
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {quickCards.map((card) => {
              const Icon = card.icon;
              if (card.href) {
                return (
                  <Link
                    key={card.title}
                    href={card.href}
                    className="flex min-h-[160px] flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/60 hover:bg-brand-tint/40"
                  >
                    <div>
                      <Icon className="h-5 w-5 text-primary" />
                      <h3 className="mt-3 text-[15px] font-bold text-foreground">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 text-[13px] leading-[19px] text-muted-foreground">
                        {card.description}
                      </p>
                    </div>
                    <p className="mt-4 text-[13px] font-semibold text-primary">
                      {card.linkText} →
                    </p>
                  </Link>
                );
              }
              return (
                <div
                  key={card.title}
                  title={
                    card.comingSoon
                      ? "Akan tersedia pada fase berikutnya"
                      : undefined
                  }
                  className="flex min-h-[160px] flex-col justify-between rounded-xl border border-border bg-card p-5 opacity-80"
                >
                  <div>
                    <Icon className="h-5 w-5 text-primary" />
                    <h3 className="mt-3 text-[15px] font-bold text-foreground">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] leading-[19px] text-muted-foreground">
                      {card.description}
                    </p>
                  </div>
                  <p className="mt-4 text-[13px] font-semibold text-primary/70">
                    {card.linkText}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Division Summary Table (Admin) */}
        {isAdmin && (
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <h2 className="font-display text-[16px] font-bold text-foreground">
                Ringkasan Cakupan Divisi &amp; JD
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="h-10 border-b border-border bg-background text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th className="px-6 py-2.5">Divisi</th>
                    <th className="px-6 py-2.5">Jumlah Jabatan</th>
                    <th className="px-6 py-2.5">Pemegang Terisi</th>
                    <th className="px-6 py-2.5">Status JD Aktif</th>
                    <th className="px-6 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departmentSummary.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-6 text-center text-xs text-muted-foreground"
                      >
                        Belum ada data divisi.
                      </td>
                    </tr>
                  ) : (
                    departmentSummary.map((dept) => {
                      const allActive =
                        dept.total > 0 && dept.active === dept.total;
                      const partialActive =
                        dept.active > 0 && dept.active < dept.total;

                      return (
                        <tr key={dept.id} className="h-14 bg-card">
                          <td className="px-6 font-medium text-foreground">
                            {dept.name}
                          </td>
                          <td className="px-6 text-slate-700">
                            {dept.total} Jabatan
                          </td>
                          <td
                            className={
                              dept.vacant > 0
                                ? "px-6 font-medium text-warning"
                                : "px-6 text-slate-700"
                            }
                          >
                            {dept.filled} / {dept.total}
                            {dept.vacant > 0
                              ? ` (${dept.vacant} Kosong)`
                              : " Terisi"}
                          </td>
                          <td className="px-6">
                            <span
                              className={
                                allActive
                                  ? "inline-flex items-center rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-text"
                                  : partialActive
                                    ? "inline-flex items-center rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning-foreground"
                                    : "inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-slate-600"
                              }
                            >
                              {dept.active} / {dept.total} Aktif
                            </span>
                          </td>
                          <td className="px-6 text-right">
                            <Link
                              href="/departments"
                              className="text-[13px] font-semibold text-primary hover:underline"
                            >
                              Kelola
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

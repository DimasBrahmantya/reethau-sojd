import type { ComponentType } from "react";
import {
  Briefcase,
  Building2,
  CalendarDays,
  CalendarRange,
  CheckSquare,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileText,
  GitFork,
  HeartHandshake,
  IdCard,
  LayoutDashboard,
  LineChart,
  ListChecks,
  ListTodo,
  Network,
  Settings,
  Target,
  Users,
} from "lucide-react";
import {
  canApproveSoJd,
  canManageUsers,
  getEffectiveHcRole,
  getHcRoleLabel,
  getRoleLabel,
  hasHcAccess,
  isAdminRole,
  isHcHeadAccess,
  isHcValidatorAccess,
  isSuperadmin,
} from "@/lib/auth/roles";
import type { AuthenticatedUser } from "@/types/domain";

export type AppModuleId = "so-jd" | "hc-planning";

export interface ModuleNavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: ComponentType<{ className?: string }>;
  implemented: boolean;
  comingSoonLabel?: string;
}

export interface ModuleNavGroup {
  title: string;
  items: ModuleNavItem[];
}

export interface AppModuleDefinition {
  id: AppModuleId;
  name: string;
  shortName: string;
  sidebarSubtitle: string;
  description: string;
  entryHref: string;
  icon: ComponentType<{ className?: string }>;
  hasAccess: (user: AuthenticatedUser) => boolean;
  getUserRoleBadge: (user: AuthenticatedUser) => string;
  getNavGroups: (user: AuthenticatedUser) => ModuleNavGroup[];
}

export const APP_MODULES: readonly AppModuleDefinition[] = [
  {
    id: "so-jd",
    name: "SO & JD",
    shortName: "SO & JD",
    sidebarSubtitle: "Manajemen SO & JD",
    description:
      "Struktur Organisasi, Jabatan, Data Karyawan, Job Description, Approval, dan Export Dokumen.",
    entryHref: "/",
    icon: Network,
    hasAccess: (user) =>
      isSuperadmin(user.role) || !hasHcAccess(user.role, user.hcRole),
    getUserRoleBadge: (user) => getRoleLabel(user.role),
    getNavGroups: (user) => {
      const isAdmin = isAdminRole(user.role);
      const canApprove = canApproveSoJd(user.role);

      const approvalNavItem: ModuleNavItem = {
        href: "/approvals",
        label: isAdmin
          ? "Pengajuan & Approval"
          : canApprove
            ? "Approval SO / JD"
            : "Pengajuan SO / JD",
        shortLabel: canApprove ? "Approval" : "Pengajuan",
        icon: ClipboardCheck,
        implemented: true,
      };

      const mainItems: ModuleNavItem[] = isAdmin
        ? [
            {
              href: "/",
              label: "Dashboard",
              shortLabel: "Dashboard",
              icon: LayoutDashboard,
              implemented: true,
            },
            {
              href: "/departments",
              label: "Direktorat & Divisi",
              shortLabel: "Unit Org",
              icon: Building2,
              implemented: true,
            },
            {
              href: "/positions",
              label: "Jabatan & Pemegang",
              shortLabel: "Jabatan",
              icon: Briefcase,
              implemented: true,
            },
            {
              href: "/employees",
              label: "Data Karyawan",
              shortLabel: "Karyawan",
              icon: IdCard,
              implemented: true,
            },
            {
              href: "/org-chart",
              label: "Bagan SO",
              shortLabel: "Bagan SO",
              icon: GitFork,
              implemented: true,
            },
            {
              href: "/job-descriptions",
              label: "Job Description",
              shortLabel: "JD",
              icon: FileText,
              implemented: true,
            },
            approvalNavItem,
            {
              href: "/export",
              label: "Export Dokumen",
              shortLabel: "Export",
              icon: Download,
              implemented: true,
            },
          ]
        : [
            {
              href: "/",
              label: "Dashboard",
              shortLabel: "Dashboard",
              icon: LayoutDashboard,
              implemented: true,
            },
            {
              href: "/org-chart",
              label: "Bagan SO",
              shortLabel: "Bagan SO",
              icon: GitFork,
              implemented: true,
            },
            {
              href: "/job-descriptions",
              label: "Job Description Aktif",
              shortLabel: "JD Aktif",
              icon: FileText,
              implemented: true,
            },
            approvalNavItem,
            {
              href: "/export",
              label: "Export Dokumen",
              shortLabel: "Export",
              icon: Download,
              implemented: true,
            },
          ];

      return [{ title: "MENU UTAMA", items: mainItems }];
    },
  },
  {
    id: "hc-planning",
    name: "HC Planning",
    shortName: "HC Plan",
    sidebarSubtitle: "HC Planning & Monitoring",
    description:
      "Perencanaan Kerja Tahunan HC, Pelaksanaan & Bukti Aktivitas, Validasi, serta Review KPI.",
    entryHref: "/hc",
    icon: CalendarRange,
    hasAccess: (user) => hasHcAccess(user.role, user.hcRole),
    getUserRoleBadge: (user) => {
      const effective = getEffectiveHcRole(user.role, user.hcRole);
      if (isSuperadmin(user.role)) {
        return "Superadmin · HC Head";
      }
      return getHcRoleLabel(effective);
    },
    getNavGroups: (user) => {
      const isValidator = isHcValidatorAccess(user.role, user.hcRole);
      const isHead = isHcHeadAccess(user.role, user.hcRole);

      const mainItems: ModuleNavItem[] = [
        {
          href: "/hc",
          label: "Annual HC Dashboard",
          shortLabel: "Dashboard",
          icon: LayoutDashboard,
          implemented: true,
        },
        {
          href: "/hc/planning",
          label: "Annual Planning",
          shortLabel: "Annual",
          icon: CalendarRange,
          implemented: true,
        },
        {
          href: "/hc/monthly-planning",
          label: "Monthly Planning",
          shortLabel: "Monthly",
          icon: CalendarDays,
          implemented: true,
        },
        {
          href: "/hc/activities",
          label: "Aktivitas & Bukti",
          shortLabel: "Aktivitas",
          icon: ListChecks,
          implemented: true,
        },
      ];

      if (isValidator) {
        mainItems.push({
          href: "/hc/validations",
          label: "Validasi Progres",
          shortLabel: "Validasi",
          icon: CheckSquare,
          implemented: true,
        });
      }

      mainItems.push({
        href: "/hc/reviews",
        label: "Monthly & Quarterly",
        shortLabel: "Review KPI",
        icon: LineChart,
        implemented: true,
      });

      const groups: ModuleNavGroup[] = [
        { title: "MODUL HC PLANNING", items: mainItems },
        {
          title: "GOVERNANCE HC",
          items: [
            {
              href: "/hc/kpi",
              label: "KPI Departemen",
              shortLabel: "KPI",
              icon: Target,
              implemented: true,
            },
            {
              href: "/hc/kpi-monitoring",
              label: "Monitoring KPI Bulanan",
              shortLabel: "Monitoring",
              icon: LineChart,
              implemented: true,
            },
            {
              href: "/hc/work-plans",
              label: "Rencana Kerja Departemen",
              shortLabel: "Rencana Kerja",
              icon: CalendarDays,
              implemented: true,
            },
            {
              href: "/hc/meetings",
              label: "Meeting & Review W4",
              shortLabel: "Meeting W4",
              icon: ClipboardCheck,
              implemented: true,
            },
            {
              href: "/hc/action-items",
              label: "Action Items",
              shortLabel: "Action Items",
              icon: ListTodo,
              implemented: true,
            },
            {
              href: "/hc/documents",
              label: "Dokumen & Approval",
              shortLabel: "Dokumen",
              icon: FileCheck2,
              implemented: true,
            },
            {
              href: "/hc/culture",
              label: "Budaya Kerja",
              shortLabel: "Budaya",
              icon: HeartHandshake,
              implemented: true,
            },
          ],
        },
      ];

      if (isHead) {
        groups.push({
          title: "PENGATURAN HC",
          items: [
            {
              href: "/hc/team",
              label: "Tim Internal HC",
              shortLabel: "Tim HC",
              icon: Users,
              implemented: true,
            },
            {
              href: "/hc/settings",
              label: "Pengaturan & Master",
              shortLabel: "Pengaturan",
              icon: Settings,
              implemented: true,
            },
          ],
        });
      }

      return groups;
    },
  },
];

export function getSharedAdminNavGroup(
  user: AuthenticatedUser
): ModuleNavGroup | null {
  if (!canManageUsers(user.role)) {
    return null;
  }

  return {
    title: "ADMINISTRASI",
    items: [
      {
        href: "/users",
        label: "User & Role",
        shortLabel: "User",
        icon: Users,
        implemented: true,
      },
    ],
  };
}

export function getAccessibleModules(
  user: AuthenticatedUser
): AppModuleDefinition[] {
  return APP_MODULES.filter((mod) => mod.hasAccess(user));
}

export function getModuleDefinition(id: AppModuleId): AppModuleDefinition {
  const found = APP_MODULES.find((mod) => mod.id === id);
  return found ?? APP_MODULES[0];
}

export function getModuleByPathname(pathname: string): AppModuleId {
  if (pathname === "/hc" || pathname.startsWith("/hc/")) {
    return "hc-planning";
  }
  return "so-jd";
}

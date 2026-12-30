import { ExportStudio } from "@/components/export/export-studio";
import { requireSession } from "@/lib/auth/guard";
import { isAdminRole } from "@/lib/auth/roles";
import { formatExportTimestamp } from "@/lib/export/template-config";
import type { ExportDocumentType, ExportFormat } from "@/lib/export/types";
import { getExportSnapshot } from "@/lib/queries/export";

interface ExportPageProps {
  searchParams: Promise<{
    type?: string;
    format?: string;
    positionId?: string;
  }>;
}

export default async function ExportPage({ searchParams }: ExportPageProps) {
  const user = await requireSession();
  const params = await searchParams;

  const initialType: ExportDocumentType =
    params.type === "jd" || params.type === "bundle" ? params.type : "so";
  const initialFormat: ExportFormat =
    params.format === "docx" || params.format === "xlsx"
      ? params.format
      : "pdf";

  const snapshot = await getExportSnapshot({
    role: user.role,
    exportedByName: user.fullName,
    type: "bundle",
  });

  return (
    <ExportStudio
      isAdmin={isAdminRole(user.role)}
      branding={snapshot.branding}
      departments={snapshot.departments}
      orgPositions={snapshot.orgPositions}
      positions={snapshot.positions}
      exportedLabel={formatExportTimestamp(snapshot.exportedAt)}
      initialType={initialType}
      initialFormat={initialFormat}
      initialPositionId={params.positionId}
    />
  );
}

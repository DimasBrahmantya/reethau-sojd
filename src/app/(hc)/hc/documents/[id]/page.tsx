import { redirect } from "next/navigation";
import { DocumentDetail } from "@/components/hc/governance/documents-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getDocumentDetail } from "@/lib/queries/hc-governance-docs";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function HcDocumentDetailPage({ params }: PageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const { id } = await params;
  const data = await getDocumentDetail(id);
  return (
    <DocumentDetail
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
      canApprove={isHcHeadAccess(user.role, user.hcRole)}
    />
  );
}

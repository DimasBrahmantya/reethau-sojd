import { redirect } from "next/navigation";
import { DocumentsWorkspace } from "@/components/hc/governance/documents-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { getDocumentListData } from "@/lib/queries/hc-governance-docs";

export default async function HcDocumentsPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getDocumentListData();
  return (
    <DocumentsWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}

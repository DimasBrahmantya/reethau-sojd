import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { canApproveSoJd, canSubmitSoJd } from "@/lib/auth/roles";
import { getApprovalPageData } from "@/lib/queries/change-requests";
import { ApprovalsManager } from "@/components/approvals/approvals-manager";

export default async function ApprovalsPage() {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const data = await getApprovalPageData();

  return (
    <ApprovalsManager
      requests={data.requests}
      departments={data.departments}
      positions={data.positions}
      currentUserId={user.id}
      currentUserRole={user.role}
      canApprove={canApproveSoJd(user.role)}
      canSubmit={canSubmitSoJd(user.role)}
    />
  );
}

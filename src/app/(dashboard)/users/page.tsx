import { redirect } from "next/navigation";
import { AuthError, requireSuperadmin } from "@/lib/auth/guard";
import { listUsersForAdmin } from "@/lib/queries/users";
import { UsersManager } from "@/components/users/users-manager";

export default async function UsersPage() {
  let admin;
  try {
    admin = await requireSuperadmin();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const users = await listUsersForAdmin();

  return <UsersManager users={users} currentUserId={admin.id} />;
}

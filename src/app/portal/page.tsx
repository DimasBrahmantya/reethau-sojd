import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { getDefaultHomePath } from "@/lib/auth/roles";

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

  redirect(getDefaultHomePath(user.role, user.hcRole));
}

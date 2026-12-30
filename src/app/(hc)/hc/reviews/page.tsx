import { redirect } from "next/navigation";
import {
  HcReviewsWorkspace,
  type ReviewsWorkspaceTab,
} from "@/components/hc/reviews/hc-reviews-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { clampMonth } from "@/lib/hc/kpi-status";
import {
  getHcReviewsWorkspaceData,
  getReferenceReviewMonth,
} from "@/lib/queries/hc-reviews";

interface HcReviewsPageProps {
  searchParams: Promise<{
    yearId?: string;
    tab?: string;
    month?: string;
    quarter?: string;
  }>;
}

export default async function HcReviewsPage({
  searchParams,
}: HcReviewsPageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const params = await searchParams;
  const yearId = typeof params.yearId === "string" ? params.yearId : null;
  const data = await getHcReviewsWorkspaceData(yearId);

  const initialTab: ReviewsWorkspaceTab =
    params.tab === "actions" || params.tab === "quarterly"
      ? params.tab
      : "monthly";

  const defaultMonth = data.activeYear
    ? getReferenceReviewMonth(data.activeYear.year)
    : new Date().getMonth() + 1;
  const parsedMonth = Number(params.month);
  const initialMonth = Number.isFinite(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
    ? clampMonth(parsedMonth)
    : defaultMonth;

  const parsedQuarter = Number(params.quarter);
  const initialQuarter =
    parsedQuarter === 1 ||
    parsedQuarter === 2 ||
    parsedQuarter === 3 ||
    parsedQuarter === 4
      ? (parsedQuarter as 1 | 2 | 3 | 4)
      : undefined;

  return (
    <HcReviewsWorkspace
      data={data}
      currentUserId={user.id}
      isValidator={isHcValidatorAccess(user.role, user.hcRole)}
      isHead={isHcHeadAccess(user.role, user.hcRole)}
      initialTab={initialTab}
      initialMonth={initialMonth}
      initialQuarter={initialQuarter}
    />
  );
}
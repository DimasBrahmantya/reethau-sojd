import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getDefaultHomePath,
  hasHcAccess,
  isAdminRole,
  isSuperadmin,
} from "@/lib/auth/roles";

const PUBLIC_PATHS = ["/login"];
const SUPERADMIN_ONLY_PATHS = ["/users"];
const ADMIN_ONLY_PATHS = ["/settings"];
const HC_MODULE_PATHS = ["/hc"];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const { data: claimsData } = await supabase.auth.getClaims();
  const userId =
    typeof claimsData?.claims?.sub === "string"
      ? claimsData.claims.sub
      : null;

  // Never issue HTTP 307 redirects on Next.js Server Action POST requests;
  // Server Actions handle auth & redirects internally via Next.js Flight headers.
  if (request.headers.has("next-action")) {
    return supabaseResponse;
  }

  const pathname = request.nextUrl.pathname;
  const isPublicPath = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  if (!userId && !isPublicPath && !pathname.startsWith("/api/")) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    return NextResponse.redirect(loginUrl);
  }

  if (userId && pathname === "/login") {
    const [profileRes, hcMemberRes] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", userId).single(),
      supabase
        .from("hc_members")
        .select("hc_role")
        .eq("profile_id", userId)
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = getDefaultHomePath(
      profileRes.data?.role,
      hcMemberRes.data?.hc_role
    );
    return NextResponse.redirect(targetUrl);
  }

  // Enforce role-restricted route protection at proxy layer as well
  const isSuperadminPath = SUPERADMIN_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
  const isAdminPath = ADMIN_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
  const isHcPath = HC_MODULE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );

  if (userId && (isSuperadminPath || isAdminPath || isHcPath)) {
    const [profileRes, hcMemberRes] = await Promise.all([
      supabase.from("profiles").select("role").eq("id", userId).single(),
      isHcPath
        ? supabase
            .from("hc_members")
            .select("hc_role")
            .eq("profile_id", userId)
            .eq("is_active", true)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    const role = profileRes.data?.role;
    const allowed = isSuperadminPath
      ? isSuperadmin(role)
      : isAdminPath
        ? isAdminRole(role)
        : hasHcAccess(role, hcMemberRes.data?.hc_role);

    if (!allowed) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      return NextResponse.redirect(homeUrl);
    }
  }

  return supabaseResponse;
}

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getDefaultHomePath } from "@/lib/auth/roles";

const PUBLIC_PATHS = ["/login"];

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

  // Role-restricted routes (/hc/*, /users, etc.) enforce authorization inside their
  // Server Component layouts & pages via React.cache()-deduplicated requireSession()
  // / requireHcMember() / requireSuperadmin(), avoiding duplicate DB roundtrips here.
  return supabaseResponse;
}

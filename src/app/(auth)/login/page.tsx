import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ReethauLogo } from "@/components/brand/reethau-logo";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";
import { LoginForm } from "@/components/auth/login-form";

export default async function LoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/");
  }

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background p-4">
      {/* Geometric Inverted Triangle Corner Motifs per docs/design.md §2.5 & §5.1 */}
      <svg
        aria-hidden="true"
        viewBox="0 0 260 220"
        className="pointer-events-none fixed -top-5 right-0 h-[180px] w-[210px] opacity-[0.08] sm:h-[220px] sm:w-[260px]"
      >
        <polygon points="0,0 260,0 130,220" fill="var(--brand-primary)" />
      </svg>
      <svg
        aria-hidden="true"
        viewBox="0 0 220 190"
        className="pointer-events-none fixed -bottom-8 -left-10 h-[150px] w-[175px] opacity-[0.10] sm:h-[190px] sm:w-[220px]"
      >
        <polygon points="0,0 220,0 110,190" fill="var(--brand-accent)" />
      </svg>

      <div className="relative z-10 w-full max-w-[440px]">
        <div className="rounded-2xl border border-border bg-card p-8 sm:p-10">
          <div className="flex flex-col items-center text-center">
            <ReethauLogo className="h-14 w-12" />
            <h1 className="mt-2.5 font-display text-[28px] font-extrabold leading-tight tracking-tight text-brand-dark">
              {BRANDING_DEFAULTS.shortName}
            </h1>
            <p className="mt-1 text-[11px] font-medium tracking-[0.28em] text-slate-600 uppercase">
              {BRANDING_DEFAULTS.tagline}
            </p>
          </div>

          <div className="my-6 h-px w-full bg-border" />

          <LoginForm />
        </div>
      </div>
    </main>
  );
}

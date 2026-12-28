import type { ReactNode } from "react";

interface PageTopbarProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

/**
 * Standard 70px white topbar per docs/design.md §3.1.
 */
export function PageTopbar({ title, subtitle, actions }: PageTopbarProps) {
  return (
    <header className="flex min-h-[70px] flex-col justify-between gap-3 border-b border-border bg-card px-6 py-3.5 sm:flex-row sm:items-center xl:px-8">
      <div className="min-w-0">
        <h1 className="truncate font-display text-[20px] font-bold tracking-tight text-foreground">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </header>
  );
}

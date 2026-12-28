import { cn } from "@/lib/utils/cn";

interface ReethauLogoProps {
  className?: string;
}

/**
 * Geometric 3-wing logo mark extracted from prototype-so-jd-reethau.figcraft
 * (Component: "Logo / Reethau Mark", 36x42).
 */
export function ReethauLogo({ className }: ReethauLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 36 42"
      fill="none"
      role="img"
      aria-label="Logo PT Reethau Cipta Energi"
      className={cn("h-9 w-8 shrink-0", className)}
    >
      <polygon points="0,6 10.1,11.9 10.1,29.3 0,35.3" fill="var(--brand-primary, #007643)" />
      <polygon points="10.3,0 36,14.6 25.9,20.4 10.3,11.9" fill="var(--brand-accent, #62B54E)" />
      <polygon points="10.3,29.3 25.9,20.6 36,26.5 10.3,41.1" fill="var(--brand-secondary, #46AC6A)" />
    </svg>
  );
}

import Image from "next/image";
import { cn } from "@/lib/utils/cn";

interface ReethauLogoProps {
  className?: string;
}

/**
 * Logo mark rendered directly from public/branding/reethau-mark.svg.
 */
export function ReethauLogo({ className }: ReethauLogoProps) {
  return (
    <Image
      src="/branding/reethau-mark.svg"
      alt="Logo PT Reethau Cipta Energi"
      width={36}
      height={42}
      priority
      unoptimized
      className={cn("h-9 w-8 shrink-0 object-contain", className)}
    />
  );
}

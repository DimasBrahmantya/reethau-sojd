import Image from "next/image";
import { cn } from "@/lib/utils/cn";

interface ReethauLogoProps {
  className?: string;
  variant?: "default" | "light";
}

/**
 * Company logo rendered directly from public/branding/reethau.png
 * (or public/branding/reethau-white.png when variant="light" on dark backgrounds).
 */
export function ReethauLogo({
  className,
  variant = "default",
}: ReethauLogoProps) {
  return (
    <Image
      src={variant === "light" ? "/branding/reethau-white.png" : "/branding/reethau.png"}
      alt="Logo PT Reethau Cipta Energi"
      width={906}
      height={428}
      priority
      unoptimized
      className={cn("h-9 w-auto shrink-0 object-contain", className)}
    />
  );
}

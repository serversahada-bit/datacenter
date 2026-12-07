import { ThumbsDown, ThumbsUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hasil follow up: Positif / Negatif — ikon + teks, tidak hanya warna. */
export function HasilBadge({ hasil, className }: { hasil: string | null; className?: string }) {
  if (hasil === "1")
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md bg-[#e6f6e9] px-1.5 py-0.5 text-xs font-medium text-[#0a6b19] dark:bg-[#5fd973]/15 dark:text-[#5fd973]",
          className,
        )}
      >
        <ThumbsUp className="size-3.5" aria-hidden /> Positif
      </span>
    );
  if (hasil === "0")
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md bg-[#fdecec] px-1.5 py-0.5 text-xs font-medium text-[#a11b1b] dark:bg-[#ff6b6b]/15 dark:text-[#ff8f8f]",
          className,
        )}
      >
        <ThumbsDown className="size-3.5" aria-hidden /> Negatif
      </span>
    );
  return <span className={cn("text-xs text-muted-foreground", className)}>Belum di-follow up</span>;
}

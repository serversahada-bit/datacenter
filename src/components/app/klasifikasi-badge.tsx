import { Award } from "lucide-react";
import { cn } from "@/lib/utils";

const STYLE: Record<string, { label: string; cls: string }> = {
  "1": { label: "Silver", cls: "bg-[#eef0f3] text-[#4a5361] dark:bg-white/10 dark:text-[#c5ccd6]" },
  "2": { label: "Gold", cls: "bg-[#fff6e0] text-[#8a5a00] dark:bg-[#fbb315]/15 dark:text-[#f7c75a]" },
  "3": { label: "Platinum", cls: "bg-[#f1eefd] text-[#4a2fc0] dark:bg-[#6a4ce2]/20 dark:text-[#b7a6ff]" },
};

/** Klasifikasi customer (Silver / Gold / Platinum) — ikon + teks. */
export function KlasifikasiBadge({ value }: { value: string | null }) {
  const s = value ? STYLE[value.trim()] : undefined;
  if (!s) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium", s.cls)}>
      <Award className="size-3.5" aria-hidden />
      {s.label}
    </span>
  );
}

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import { percentChange } from "@/lib/format";

/** Perubahan vs bulan lalu — selalu ikon + teks, bukan warna saja. */
export function Delta({
  current,
  previous,
  previousLabel,
}: {
  current: number;
  previous: number;
  previousLabel: string;
}) {
  const pct = percentChange(current, previous);
  if (pct === null) {
    return <p className="text-xs text-muted-foreground">Tidak ada data {previousLabel}</p>;
  }
  const up = pct > 0.05;
  const down = pct < -0.05;
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
  const text = `${up ? "+" : ""}${pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
  return (
    <p className="flex items-center gap-1 text-xs text-muted-foreground">
      <span
        className={cn(
          "inline-flex items-center gap-0.5 font-medium",
          up && "text-[#0a7a1c] dark:text-[#3ccf55]",
          down && "text-[#c23435] dark:text-[#f07475]",
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {text}
      </span>
      <span>vs {previousLabel}</span>
    </p>
  );
}

export function StatTile({
  label,
  value,
  children,
  className,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-xl border bg-card p-4 sm:p-5", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{value}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

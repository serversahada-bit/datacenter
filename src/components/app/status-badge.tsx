import { CheckCircle2, CircleDashed, Clock, Undo2, Minus, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { statusGroup } from "@/lib/status-paket";

const STYLE = {
  selesai: { icon: CheckCircle2, cls: "bg-[#e9f7ec] text-[#0a6b19] dark:bg-[#0aac23]/15 dark:text-[#5fd973]" },
  retur: { icon: Undo2, cls: "bg-[#fdeceb] text-[#b22f30] dark:bg-[#dc3c3d]/15 dark:text-[#f28585]" },
  proses: { icon: Clock, cls: "bg-[#fff6e0] text-[#8a5a00] dark:bg-[#fbb315]/15 dark:text-[#f7c75a]" },
  kosong: { icon: Minus, cls: "text-muted-foreground" },
} as const;

/** Status pembayaran (resi ada di data pencairan Ninja Express = sudah terbayar). */
export function PaymentBadge({ lunas }: { lunas: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
        lunas ? STYLE.selesai.cls : "bg-muted text-muted-foreground",
      )}
    >
      {lunas ? <Wallet className="size-3.5 shrink-0" aria-hidden /> : <CircleDashed className="size-3.5 shrink-0" aria-hidden />}
      {lunas ? "Sudah terbayar" : "Belum terbayar"}
    </span>
  );
}

/** Status paket: selalu ikon + teks, warna hanya penguat. */
export function StatusBadge({ status, label }: { status: string | null; label?: string | null }) {
  const g = statusGroup(status);
  const { icon: Icon, cls } = STYLE[g];
  return (
    <span
      className={cn(
        "inline-flex max-w-44 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
        cls,
      )}
      title={status ?? "Belum ada data tracking"}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{g === "kosong" ? "Belum ada" : (label ?? status)}</span>
    </span>
  );
}

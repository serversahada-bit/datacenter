import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Paging sederhana. `base` = alamat + query string filter (tanpa page). */
export function Pagination({ page, pages, base }: { page: number; pages: number; base: string }) {
  if (pages <= 1) return null;
  const href = (p: number) => {
    const [path, qs = ""] = base.split("?");
    const params = new URLSearchParams(qs);
    if (p > 1) params.set("page", String(p));
    else params.delete("page");
    const s = params.toString();
    return s ? `${path}?${s}` : path;
  };
  const prev = page <= 1;
  const next = page >= pages;
  return (
    <nav aria-label="Halaman" className="flex items-center justify-between gap-2 border-t px-4 py-3">
      <p className="text-xs text-muted-foreground tabular">
        Halaman {formatNumber(page)} dari {formatNumber(pages)}
      </p>
      <div className="flex gap-2">
        <Link
          aria-disabled={prev}
          tabIndex={prev ? -1 : undefined}
          href={href(Math.max(1, page - 1))}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), prev && "pointer-events-none opacity-50")}
        >
          <ChevronLeft aria-hidden /> Sebelumnya
        </Link>
        <Link
          aria-disabled={next}
          tabIndex={next ? -1 : undefined}
          href={href(Math.min(pages, page + 1))}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), next && "pointer-events-none opacity-50")}
        >
          Berikutnya <ChevronRight aria-hidden />
        </Link>
      </div>
    </nav>
  );
}

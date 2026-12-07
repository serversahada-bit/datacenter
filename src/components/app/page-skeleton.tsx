import { Skeleton } from "@/components/ui/skeleton";

/** Tampilan sementara halaman dashboard saat data dimuat. */
export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <Skeleton className="h-7 w-48" />
          <Skeleton className="mt-2 h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}

/** Tampilan sementara untuk halaman tabel. */
export function TableSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Memuat" className="mt-4 overflow-hidden rounded-xl border bg-card">
      <Skeleton className="h-10 rounded-none" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-4 border-t px-4 py-3">
          <Skeleton className="h-9 w-24" />
          <Skeleton className="h-9 flex-1" />
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-24" />
        </div>
      ))}
    </div>
  );
}

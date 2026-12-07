import { Suspense } from "react";
import { Hammer } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { requireMenu } from "@/lib/dal";
import { PageHeader } from "@/components/app/page-header";

// Halaman menu yang belum dipindahkan. Hanya menu yang dimiliki user yang bisa dibuka;
// alamat lain → 404.
export default function ComingSoonPage({ params }: PageProps<"/[...slug]">) {
  return (
    <Suspense fallback={<Skeleton className="h-80 rounded-xl" />}>
      <ComingSoon params={params} />
    </Suspense>
  );
}

async function ComingSoon({ params }: { params: PageProps<"/[...slug]">["params"] }) {
  const { slug } = await params;
  const item = await requireMenu("/" + slug.join("/"));

  return (
    <>
      <PageHeader title={item.title} />
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-20 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Hammer className="size-5" aria-hidden />
        </span>
        <h2 className="mt-4 text-lg font-medium">Sedang dipindahkan</h2>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          Menu ini dibangun di <strong>Tahap {item.tahap}</strong>. Sementara itu, gunakan menu yang
          sama di aplikasi lama.
        </p>
      </div>
    </>
  );
}

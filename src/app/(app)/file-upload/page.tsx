import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { requireMenu } from "@/lib/dal";
import { FILE_PAGE_SIZE, getFileUploads } from "@/lib/queries/file-upload";
import { formatDate, formatNumber } from "@/lib/format";
import { spPage, spStr } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { Pagination } from "@/components/app/pagination";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "File Upload" };

export default function FileUploadPage({ searchParams }: PageProps<"/file-upload">) {
  return (
    <>
      <PageHeader
        title="List File Upload"
        description="Riwayat file Google Sheets dan Excel yang sudah diimpor ke database, terbaru di atas."
      />
      <Suspense fallback={<TableSkeleton />}>
        <FileUploadContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function FileUploadContent({ searchParams }: { searchParams: PageProps<"/file-upload">["searchParams"] }) {
  await requireMenu("/file-upload");
  const sp = await searchParams;
  const q = spStr(sp, "q");
  const page = spPage(sp);
  const data = await getFileUploads(page, q);
  const from = data.total === 0 ? 0 : (page - 1) * FILE_PAGE_SIZE + 1;

  return (
    <>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="relative block w-full max-w-sm">
          <span className="sr-only">Cari file</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Nama file, sheet, atau operator" className="h-9 pl-8" />
        </label>
        <Button type="submit" variant="secondary" className="h-9">
          Cari
        </Button>
        {q && (
          <Link href="/file-upload" className={cn(buttonVariants({ variant: "ghost" }), "h-9")}>
            <X aria-hidden /> Reset
          </Link>
        )}
      </form>

      <div className="mt-4 overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-14 px-4 py-2.5 text-right font-medium">No</th>
                <th className="px-4 py-2.5 font-medium">Nama file</th>
                <th className="px-4 py-2.5 font-medium">Sheet</th>
                <th className="px-4 py-2.5 font-medium">Diupload oleh</th>
                <th className="px-4 py-2.5 font-medium">Waktu upload</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-16 text-center text-muted-foreground">
                    {q ? "Tidak ada file yang cocok." : "Belum ada file yang diupload."}
                  </td>
                </tr>
              )}
              {data.rows.map((r, i) => (
                <tr key={r.id} className="border-t hover:bg-muted/40">
                  <td className="tabular px-4 py-2.5 text-right text-muted-foreground">{formatNumber(from + i)}</td>
                  <td className="max-w-md px-4 py-2.5 font-medium break-words">{r.nama_file}</td>
                  <td className="px-4 py-2.5">{r.sheet}</td>
                  <td className="px-4 py-2.5">{r.operator_upload || "—"}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {formatDate(r.tgl_upload)}{" "}
                    <span className="text-muted-foreground">{r.tgl_upload?.slice(11, 16)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pages={data.pages} base={q ? `/file-upload?q=${encodeURIComponent(q)}` : "/file-upload"} />
      </div>
    </>
  );
}

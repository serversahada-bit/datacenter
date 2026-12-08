import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { findMenu, requireMenu } from "@/lib/dal";
import { getServiceAccountEmail } from "@/lib/google-sheets";
import { FORMAT_EKSPEDISI, petunjukFormat, type Ekspedisi } from "@/lib/import/excel-ekspedisi";
import { PageHeader } from "@/components/app/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { ExcelUploadCard, TransaksiSheetForm } from "../forms";
import { ShareHint } from "../share-hint";
import { AutoSyncSection } from "../auto-sync-section";

export const metadata: Metadata = { title: "Google Sheets" };

export default function GoogleSheetsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <GoogleSheetsContent />
    </Suspense>
  );
}

async function GoogleSheetsContent() {
  await requireMenu("/update-data/google-sheets");
  const [email, bisaLihatRiwayat] = await Promise.all([getServiceAccountEmail(), findMenu("/file-upload")]);

  return (
    <>
      <PageHeader
        title="Update Data Transaksi"
        description="Impor transaksi & customer dari Google Sheets, dan status pembayaran COD dari file Excel ekspedisi."
        actions={
          bisaLihatRiwayat && (
            <Link href="/file-upload" className={buttonVariants({ variant: "outline" })}>
              <History aria-hidden /> Riwayat upload
            </Link>
          )
        }
      />

      <div className="space-y-6">
        <AutoSyncSection jenis="transaksi" />

        <Card>
          <CardHeader>
            <CardTitle>Transaksi dari Google Sheets</CardTitle>
            <CardDescription>
              Sheet dibaca mulai baris judul yang kolom A-nya <q>Tanggal Proses</q>. Transaksi dicocokkan lewat{" "}
              <q>Unique Code</q>, customer lewat nomor <q>CONTACT*</q>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ShareHint email={email} />
            <TransaksiSheetForm />
          </CardContent>
        </Card>

        <section aria-labelledby="excel-title">
          <h2 id="excel-title" className="text-base font-semibold">
            Pembayaran COD dari ekspedisi
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Resi yang ada di file ini dianggap sudah dibayar (status <q>Lunas</q> di List Transaksi). Resi yang sudah
            ada akan diperbarui.
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(Object.keys(FORMAT_EKSPEDISI) as Ekspedisi[]).map((e) => (
              <ExcelUploadCard key={e} jenis={e} label={FORMAT_EKSPEDISI[e].label} petunjuk={petunjukFormat(e)} />
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

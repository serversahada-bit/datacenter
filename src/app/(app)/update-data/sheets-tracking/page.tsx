import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import { findMenu, requireMenu } from "@/lib/dal";
import { getServiceAccountEmail } from "@/lib/google-sheets";
import { TRACKING_JUDUL } from "@/lib/import/tracking-sheet";
import { PageHeader } from "@/components/app/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { TrackingSheetForm } from "../forms";
import { ShareHint } from "../share-hint";
import { AutoSyncSection } from "../auto-sync-section";

export const metadata: Metadata = { title: "Sheets Tracking" };

export default function SheetsTrackingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <SheetsTrackingContent />
    </Suspense>
  );
}

const huruf = (i: number) => String.fromCharCode(65 + i);

async function SheetsTrackingContent() {
  await requireMenu("/update-data/sheets-tracking");
  const [email, bisaLihatRiwayat] = await Promise.all([getServiceAccountEmail(), findMenu("/file-upload")]);

  return (
    <>
      <PageHeader
        title="Update Data Tracking"
        description="Perbarui status pengiriman paket dari Google Sheets ke menu Tracking Transaksi."
        actions={
          bisaLihatRiwayat && (
            <Link href="/file-upload" className={buttonVariants({ variant: "outline" })}>
              <History aria-hidden /> Riwayat upload
            </Link>
          )
        }
      />

      <div className="space-y-6">
        <AutoSyncSection jenis="tracking" />

        <Card>
          <CardHeader>
            <CardTitle>Tracking dari Google Sheets</CardTitle>
            <CardDescription>
              Baris 1 dianggap judul; data dibaca mulai baris 2. Resi yang sudah ada akan diperbarui.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ShareHint email={email} />
            <TrackingSheetForm />
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground hover:text-foreground">Urutan kolom yang dibaca</summary>
              <ol className="mt-2 grid gap-x-6 gap-y-0.5 text-muted-foreground sm:grid-cols-2 lg:grid-cols-3">
                {TRACKING_JUDUL.map((j, i) => (
                  <li key={j}>
                    <span className="inline-block w-5 font-mono text-xs text-foreground">{huruf(i)}</span> {j}
                  </li>
                ))}
              </ol>
            </details>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

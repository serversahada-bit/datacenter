import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireMenu } from "@/lib/dal";
import { FU_JADWAL, FU_JEDA_HARI, getJadwalFu, selisihHari } from "@/lib/queries/cs";
import { formatDate, formatNumber } from "@/lib/format";
import { spStr, todayJakarta } from "@/lib/sql";
import { PageHeader } from "@/components/app/page-header";
import { TableSkeleton } from "@/components/app/page-skeleton";
import { KlasifikasiBadge } from "@/components/app/klasifikasi-badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { HasilBadge } from "../hasil-badge";
import { FuSheet } from "./fu-form";

export const metadata: Metadata = { title: "List Customer Follow Up" };

const EXPORT_URL = "/cs/customer/export";

export default function CsCustomerPage({ searchParams }: PageProps<"/cs/customer">) {
  return (
    <>
      <PageHeader
        title="List Customer Follow Up"
        description={`Jadwal hari ini: ${FU_JADWAL} customer dengan transaksi terakhir paling lama yang belum di-follow up ${FU_JEDA_HARI} hari terakhir.`}
        actions={
          // Route handler file Excel, bukan halaman — sengaja <a> biasa.
          <a href={EXPORT_URL} download className={cn(buttonVariants({ variant: "outline" }), "h-9")}>
            <Download aria-hidden /> Download Excel
          </a>
        }
      />
      <Suspense fallback={<TableSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const TAB = [
  { key: "", label: "Semua" },
  { key: "belum", label: "Belum" },
  { key: "sudah", label: "Sudah" },
] as const;

async function Content({ searchParams }: { searchParams: PageProps<"/cs/customer">["searchParams"] }) {
  await requireMenu("/cs/customer");
  const sp = await searchParams;
  const tab = spStr(sp, "status") === "belum" ? "belum" : spStr(sp, "status") === "sudah" ? "sudah" : "";
  const hariIni = todayJakarta();
  const jadwal = await getJadwalFu(hariIni);

  const positif = jadwal.filter((r) => r.hasil_hari_ini === "1").length;
  const negatif = jadwal.filter((r) => r.hasil_hari_ini === "0").length;
  const sudah = positif + negatif;
  const rows = jadwal
    .map((r, i) => ({ ...r, no: i + 1 }))
    .filter((r) => (tab === "belum" ? r.hasil_hari_ini === null : tab === "sudah" ? r.hasil_hari_ini !== null : true));

  return (
    <>
      <section aria-label="Ringkasan hari ini" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label="Jadwal hari ini" value={jadwal.length} note={formatDate(hariIni)} />
        <Tile
          label="Sudah di-follow up"
          value={sudah}
          note={jadwal.length ? `${Math.round((sudah / jadwal.length) * 100)}% dari jadwal` : undefined}
        />
        <Tile label="Positif" value={positif} />
        <Tile label="Negatif" value={negatif} />
      </section>

      <nav aria-label="Saring status" className="mt-5 mb-2 flex gap-1">
        {TAB.map((t) => {
          const n = t.key === "belum" ? jadwal.length - sudah : t.key === "sudah" ? sudah : jadwal.length;
          return (
            <Link
              key={t.key}
              href={t.key ? `/cs/customer?status=${t.key}` : "/cs/customer"}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm",
                tab === t.key ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted",
              )}
            >
              {t.label} <span className="tabular">({formatNumber(n)})</span>
            </Link>
          );
        })}
      </nav>

      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-2.5 font-medium">No</th>
                <th className="px-4 py-2.5 font-medium">Customer</th>
                <th className="px-4 py-2.5 font-medium">Alamat</th>
                <th className="px-4 py-2.5 text-right font-medium">RO</th>
                <th className="px-4 py-2.5 font-medium">Transaksi terakhir</th>
                <th className="px-4 py-2.5 font-medium">Klasifikasi</th>
                <th className="px-4 py-2.5 font-medium">Follow up sebelumnya</th>
                <th className="px-4 py-2.5 font-medium">Hari ini</th>
                <th className="px-4 py-2.5 font-medium">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center text-muted-foreground">
                    {tab === "belum"
                      ? "Semua customer di jadwal hari ini sudah di-follow up."
                      : tab === "sudah"
                        ? "Belum ada customer yang di-follow up hari ini."
                        : "Tidak ada customer yang perlu di-follow up hari ini."}
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const rentang = selisihHari(r.tgl_terakhir, hariIni);
                const sebelumnya = r.riwayat.find((x) => x.tgl_fu.slice(0, 10) !== hariIni);
                const alamat = [r.alamat_customer, r.kecamatan, r.kabupaten, r.provinsi && `Prov. ${r.provinsi}`]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <tr key={r.id_customer} className="border-t align-top hover:bg-muted/40">
                    <td className="tabular px-4 py-3 text-muted-foreground">{r.no}</td>
                    <td className="max-w-52 px-4 py-3">
                      <div className="truncate font-medium">{r.nama_customer || "—"}</div>
                      <div className="mt-0.5 text-xs text-muted-foreground tabular">{r.hp_customer}</div>
                      {r.crm && <div className="mt-0.5 text-xs text-muted-foreground">CRM: {r.crm}</div>}
                    </td>
                    <td className="max-w-72 px-4 py-3">
                      <div className="line-clamp-2 text-xs text-muted-foreground" title={alamat}>
                        {alamat || "—"}
                      </div>
                    </td>
                    <td className="tabular px-4 py-3 text-right">{r.ro_count || "—"}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDate(r.tgl_terakhir)}
                      {rentang !== null && (
                        <div className="text-xs text-muted-foreground tabular">{formatNumber(rentang)} hari lalu</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <KlasifikasiBadge value={r.klasifikasi} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {sebelumnya ? (
                        <>
                          {formatDate(sebelumnya.tgl_fu)}
                          <div className="mt-0.5">
                            <HasilBadge hasil={sebelumnya.hasil_fu} />
                          </div>
                        </>
                      ) : (
                        <span className="text-xs text-muted-foreground">Belum pernah</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <HasilBadge hasil={r.hasil_hari_ini} />
                    </td>
                    <td className="px-4 py-2 text-right">
                      <FuSheet
                        c={{
                          hp: r.hp_customer,
                          nama: r.nama_customer || r.hp_customer,
                          alamat,
                          ro: r.ro_count,
                          transaksiTerakhir: r.tgl_terakhir,
                          hasilHariIni: r.hasil_hari_ini,
                          riwayat: r.riwayat,
                        }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular">{formatNumber(value)}</p>
      {note && <p className="text-xs text-muted-foreground">{note}</p>}
    </div>
  );
}

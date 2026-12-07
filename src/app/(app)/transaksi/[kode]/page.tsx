import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { canUse, findMenu, KELENGKAPAN, requireMenu } from "@/lib/dal";
import { getTransaksiByKode, produkList } from "@/lib/queries/transaksi";
import { getStatusRingkasMap, statusRingkas } from "@/lib/queries/lookup";
import { formatDate, formatNumber, formatRupiah } from "@/lib/format";
import { PageHeader } from "@/components/app/page-header";
import { PaymentBadge, StatusBadge } from "@/components/app/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { HapusButton } from "./hapus-button";

export const metadata: Metadata = { title: "Detail Transaksi" };

export default function DetailTransaksiPage({ params }: PageProps<"/transaksi/[kode]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
      <Detail params={params} />
    </Suspense>
  );
}

function Item({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "font-mono break-all" : "break-words"}>{children || "—"}</dd>
    </div>
  );
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const toNum = (v: string | null) => {
  if (!v?.trim()) return null;
  const n = Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);
  return Number.isFinite(n) ? n : null;
};

async function Detail({ params }: { params: PageProps<"/transaksi/[kode]">["params"] }) {
  await requireMenu("/transaksi");
  const { kode } = await params;
  const [r, statusMap, bolehHapus, menuCustomer] = await Promise.all([
    getTransaksiByKode(safeDecode(kode)),
    getStatusRingkasMap(),
    canUse(KELENGKAPAN.HAPUS_TRANSAKSI),
    findMenu("/customer"),
  ]);
  if (!r) notFound();
  const produk = produkList(r);
  const hp = (r.contack ?? "").replace(/[+\s]/g, "");

  return (
    <>
      <Link href="/transaksi" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> List Transaksi
      </Link>
      <PageHeader
        title={`Transaksi ${r.kode_booking}`}
        description={
          <>
            Diproses {formatDate(r.tanggal_proses)}
            {r.time_stamp && <> · masuk {r.time_stamp}</>}
          </>
        }
        actions={bolehHapus ? <HapusButton kode={r.kode_booking} /> : undefined}
      />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Produk & nilai</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="pb-2 font-normal">Barang</th>
                  <th className="pb-2 text-right font-normal">Jumlah</th>
                  <th className="pb-2 text-right font-normal">Harga</th>
                </tr>
              </thead>
              <tbody>
                {produk.length === 0 && (
                  <tr className="border-t">
                    <td colSpan={3} className="py-2 text-muted-foreground">Tidak ada data produk.</td>
                  </tr>
                )}
                {produk.map((p, i) => {
                  const h = toNum(p.harga);
                  return (
                    <tr key={i} className="border-t">
                      <td className="py-2 pr-2">{p.barang}</td>
                      <td className="tabular py-2 text-right">{p.jumlah ?? "—"}</td>
                      <td className="tabular py-2 text-right">{h === null ? p.harga ?? "—" : formatRupiah(h)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <dl className="mt-4 border-t pt-3 text-sm">
              {[
                ["Total harga", r.total_harga, 1],
                ["Ongkir", r.ongkir, 1],
                ["Fee", r.fee, 1],
                ["Diskon", r.diskon, -1],
              ].map(([label, v, sign]) => (
                <div key={label as string} className="flex justify-between py-1">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular">
                    {sign === -1 && Number(v) > 0 ? "− " : ""}
                    {formatRupiah(Number(v))}
                  </dd>
                </div>
              ))}
              <div className="mt-1 flex justify-between border-t pt-2 font-semibold">
                <dt>Total bersih</dt>
                <dd className="tabular">{formatRupiah(r.omset)}</dd>
              </div>
            </dl>
            {(r.promo || r.hadiah) && (
              <dl className="mt-3 border-t pt-2">
                {r.promo && <Item label="Promo">{r.promo}</Item>}
                {r.hadiah && <Item label="Hadiah">{r.hadiah}</Item>}
              </dl>
            )}
          </CardContent>
        </Card>

        <div className="grid content-start gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent>
              <dl>
                <Item label="Nama">{r.first_name}</Item>
                <Item label="No. HP">
                  {menuCustomer && hp ? (
                    <Link href={`/customer/${hp}`} className="inline-flex items-center gap-0.5 text-primary hover:underline">
                      {r.contack} <ArrowUpRight className="size-3.5" aria-hidden />
                    </Link>
                  ) : (
                    r.contack
                  )}
                </Item>
                <Item label="Alamat">{r.alamat}</Item>
                <Item label="Wilayah">{[r.kecamatan, r.kota, r.provinsi].filter(Boolean).join(", ")}</Item>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pengiriman & pembayaran</CardTitle>
            </CardHeader>
            <CardContent>
              <dl>
                <Item label="Ekspedisi">{r.ekspedisi}</Item>
                <Item label="Resi" mono>{r.resi}</Item>
                <Item label="Status paket">
                  <StatusBadge status={r.status_paket} label={statusRingkas(statusMap, r.status_paket)} />
                  {r.tgl_st_terakhir && (
                    <span className="ml-2 text-xs text-muted-foreground">per {formatDate(r.tgl_st_terakhir)}</span>
                  )}
                </Item>
                <Item label="Cara bayar">
                  {r.cara_bayar || r.tipe_pembayaran}
                  {r.cara_bayar && r.tipe_pembayaran && r.cara_bayar !== r.tipe_pembayaran && (
                    <span className="text-muted-foreground"> ({r.tipe_pembayaran})</span>
                  )}
                </Item>
                <Item label="Pembayaran">
                  <PaymentBadge lunas={!!Number(r.lunas)} />
                </Item>
                <Item label="Gudang">{r.gudang}</Item>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tim</CardTitle>
            </CardHeader>
            <CardContent>
              <dl>
                <Item label="CS">
                  {r.kelompok_cs || r.cs}
                  {r.kelompok_cs && r.cs && r.kelompok_cs.toUpperCase() !== r.cs.toUpperCase() && (
                    <span className="text-muted-foreground"> ({r.cs})</span>
                  )}
                </Item>
                <Item label="ADV">
                  {r.kelompok_adv || r.adv}
                  {r.kelompok_adv && r.adv && r.kelompok_adv.toUpperCase() !== r.adv.toUpperCase() && (
                    <span className="text-muted-foreground"> ({r.adv})</span>
                  )}
                </Item>
                <Item label="RO sheet">{r.ro}</Item>
                <Item label="Keterangan">{r.keterangan}</Item>
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">ID internal {formatNumber(r.id)}</p>
    </>
  );
}

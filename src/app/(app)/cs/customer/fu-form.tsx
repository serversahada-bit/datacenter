"use client";

import { useActionState, useId, useState } from "react";
import { AlertCircle, Loader2, MessageCircle, PhoneCall } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RiwayatFu } from "@/lib/queries/cs";
import { HasilBadge } from "../hasil-badge";
import { simpanFuAction, type FuState } from "./actions";

export type FuCustomer = {
  hp: string;
  nama: string;
  alamat: string;
  ro: string | null;
  transaksiTerakhir: string | null;
  hasilHariIni: string | null;
  riwayat: RiwayatFu[];
};

/** Nomor WhatsApp dari no. HP customer (+62…/0…). */
function waLink(hp: string) {
  const d = hp.replace(/\D/g, "").replace(/^0/, "62");
  return d.length >= 9 ? `https://wa.me/${d}` : null;
}

export function FuSheet({ c }: { c: FuCustomer }) {
  const [open, setOpen] = useState(false);
  const [state, run, pending] = useActionState(async (prev: FuState, fd: FormData) => {
    const r = await simpanFuAction(prev, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  const uid = useId();
  const wa = waLink(c.hp);
  const sudah = c.hasilHariIni !== null;

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={<Button variant={sudah ? "ghost" : "outline"} size="sm" aria-label={`Follow up ${c.nama}`} />}
      >
        {sudah ? "Ubah" : "Follow up"}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Follow up {c.nama}</SheetTitle>
          <SheetDescription>Catat respon customer setelah dihubungi.</SheetDescription>
        </SheetHeader>
        <form action={run} className="flex min-h-0 flex-1 flex-col">
          <input type="hidden" name="hp" value={c.hp} />
          <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">No. HP</dt>
              <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="tabular">{c.hp}</span>
                {wa && (
                  <a
                    href={wa}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
                  </a>
                )}
                <a href={`tel:${c.hp}`} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                  <PhoneCall className="size-3.5" aria-hidden /> Telepon
                </a>
              </dd>
              <dt className="text-muted-foreground">Alamat</dt>
              <dd>{c.alamat || "—"}</dd>
              <dt className="text-muted-foreground">Repeat order</dt>
              <dd className="tabular">{c.ro || "—"}</dd>
              <dt className="text-muted-foreground">Transaksi terakhir</dt>
              <dd>{formatDate(c.transaksiTerakhir)}</dd>
            </dl>

            <fieldset>
              <legend className="mb-2 text-sm font-medium">Respon customer</legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { v: "1", label: "Positif", hint: "Tertarik / mau order" },
                  { v: "0", label: "Negatif", hint: "Tidak tertarik / tidak respon" },
                ].map((o) => (
                  <label
                    key={o.v}
                    className={cn(
                      "flex cursor-pointer flex-col rounded-lg border px-3 py-2.5 text-sm transition-colors",
                      "has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                    )}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="hasil"
                        value={o.v}
                        required
                        defaultChecked={c.hasilHariIni === o.v}
                        className="accent-primary"
                      />
                      {o.label}
                    </span>
                    <span className="mt-0.5 pl-5 text-xs text-muted-foreground">{o.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-1.5">
              <label htmlFor={`${uid}-ket`} className="text-sm font-medium">
                Catatan <span className="font-normal text-muted-foreground">(opsional)</span>
              </label>
              <textarea
                id={`${uid}-ket`}
                name="keterangan"
                rows={3}
                maxLength={1000}
                defaultValue={sudah ? (c.riwayat[0]?.keterangan ?? "") : ""}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>

            <section aria-labelledby={`${uid}-riw`}>
              <h3 id={`${uid}-riw`} className="mb-2 text-sm font-medium">
                Riwayat follow up
              </h3>
              {c.riwayat.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum pernah di-follow up.</p>
              ) : (
                <ol className="space-y-2 text-sm">
                  {c.riwayat.map((r, i) => (
                    <li key={i} className="rounded-lg border px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular">
                          {formatDate(r.tgl_fu)} <span className="text-muted-foreground">{r.tgl_fu.slice(11, 16)}</span>
                        </span>
                        <HasilBadge hasil={r.hasil_fu} />
                      </div>
                      {(r.nama_cs || r.keterangan) && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {[r.nama_cs, r.keterangan].filter(Boolean).join(" · ")}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {state?.error && (
              <p role="alert" className="flex items-start gap-1.5 text-sm text-destructive">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.error}
              </p>
            )}
          </div>
          <SheetFooter className="border-t">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              Simpan
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

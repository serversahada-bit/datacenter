"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hapusTransaksiAction } from "../actions";

/** Hapus = menandai st_transaksi = 1 (data tetap ada di database, hanya disembunyikan). */
export function HapusButton({ kode }: { kode: string }) {
  const [state, action, pending] = useActionState(hapusTransaksiAction, undefined);
  const [confirm, setConfirm] = useState(false);

  if (!confirm) {
    return (
      <Button variant="outline" className="h-9 text-destructive hover:text-destructive" onClick={() => setConfirm(true)}>
        <Trash2 aria-hidden /> Hapus transaksi
      </Button>
    );
  }

  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <input type="hidden" name="kode" value={kode} />
      <p className="text-sm">
        Hapus transaksi <span className="font-mono font-medium">{kode}</span>? Transaksi tidak akan dihitung lagi di
        semua laporan.
      </p>
      {state?.error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
          <AlertCircle className="size-4" aria-hidden /> {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="ghost" className="h-9" onClick={() => setConfirm(false)} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" variant="destructive" className="h-9" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
          Ya, hapus
        </Button>
      </div>
    </form>
  );
}

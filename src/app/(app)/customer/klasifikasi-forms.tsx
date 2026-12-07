"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/app/native-select";
import { klasifikasiOtomatisAction, ubahKlasifikasiAction, type KlasState } from "./actions";

function Message({ state }: { state: KlasState }) {
  if (!state) return null;
  return state.error ? (
    <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
      <AlertCircle className="size-3.5" aria-hidden /> {state.error}
    </p>
  ) : (
    <p role="status" className="flex items-center gap-1.5 text-xs text-[#0a6b19] dark:text-[#5fd973]">
      <CheckCircle2 className="size-3.5" aria-hidden /> {state.ok}
    </p>
  );
}

/** Tombol klasifikasi otomatis (Silver/Gold/Platinum) untuk customer yang belum diklasifikasi. */
export function KlasifikasiOtomatisButton({ belum }: { belum: number }) {
  const [state, action, pending] = useActionState(klasifikasiOtomatisAction, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <Button type="submit" variant="outline" className="h-9" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
        Klasifikasi otomatis
        {belum > 0 && <span className="text-xs text-muted-foreground">({belum.toLocaleString("id-ID")} belum)</span>}
      </Button>
      <Message state={state} />
    </form>
  );
}

export function UbahKlasifikasiForm({ id, value }: { id: number; value: string | null }) {
  const [state, action, pending] = useActionState(ubahKlasifikasiAction, undefined);
  return (
    <form action={action} className="space-y-1.5">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <NativeSelect name="klasifikasi" defaultValue={value ?? ""} aria-label="Klasifikasi" className="w-36">
          <option value="">Belum ada</option>
          <option value="1">Silver</option>
          <option value="2">Gold</option>
          <option value="3">Platinum</option>
        </NativeSelect>
        <Button type="submit" variant="secondary" className="h-9" disabled={pending}>
          {pending && <Loader2 className="animate-spin" aria-hidden />}
          Simpan
        </Button>
      </div>
      <Message state={state} />
    </form>
  );
}

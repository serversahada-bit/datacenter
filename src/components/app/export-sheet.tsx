"use client";

import { useRef, useState } from "react";
import { Download } from "lucide-react";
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
import type { ColumnOption } from "@/lib/export-columns";

/**
 * Tombol "Download Excel" + panel pilihan kolom.
 * Form GET biasa ke route handler; filter yang sedang aktif ikut sebagai input tersembunyi.
 */
export function ExportSheet({
  action,
  params,
  columns,
  summary,
}: {
  action: string;
  /** Filter aktif; nilai array = filter pilihan ganda (dikirim sebagai kunci berulang). */
  params: Record<string, string | string[]>;
  columns: ColumnOption[];
  /** Keterangan data yang akan diunduh, mis. "1.240 transaksi" */
  summary?: string;
}) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set(columns.map((c) => c.key)));
  const formRef = useRef<HTMLFormElement>(null);
  const groups = [...new Set(columns.map((c) => c.group))];
  const none = checked.size === 0;

  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" className="h-9" />}>
        <Download aria-hidden /> Download Excel
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Download Excel</SheetTitle>
          <SheetDescription>
            Pilih kolom yang ikut di file. {summary && <>Data: {summary}, sesuai filter yang aktif.</>}
          </SheetDescription>
        </SheetHeader>

        <form ref={formRef} method="get" action={action} className="flex min-h-0 flex-1 flex-col">
          {Object.entries(params).flatMap(([k, v]) =>
            (Array.isArray(v) ? v : [v]).map((val, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={val} />),
          )}

          <div className="flex items-center gap-2 px-4">
            <Button type="button" size="sm" variant="secondary" onClick={() => setChecked(new Set(columns.map((c) => c.key)))}>
              Pilih semua
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setChecked(new Set())}>
              Kosongkan
            </Button>
            <span className="ml-auto text-xs text-muted-foreground tabular">
              {checked.size}/{columns.length} kolom
            </span>
          </div>

          <div className="mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4">
            {groups.map((g) => (
              <fieldset key={g}>
                <legend className="mb-1.5 text-xs font-medium text-muted-foreground">{g}</legend>
                <div className="grid grid-cols-2 gap-1.5">
                  {columns
                    .filter((c) => c.group === g)
                    .map((c) => (
                      <label
                        key={c.key}
                        className="flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm has-checked:border-primary/40 has-checked:bg-accent"
                      >
                        <input
                          type="checkbox"
                          name="kolom"
                          value={c.key}
                          checked={checked.has(c.key)}
                          onChange={() => toggle(c.key)}
                          className="size-4 accent-[var(--primary)]"
                        />
                        <span className="truncate">{c.label}</span>
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
          </div>

          <SheetFooter className="border-t">
            {none && <p className="text-xs text-destructive">Pilih minimal satu kolom.</p>}
            <Button type="submit" disabled={none} className="h-9">
              <Download aria-hidden /> Download .xlsx
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

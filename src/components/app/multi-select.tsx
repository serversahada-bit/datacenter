"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type MultiOption = { value: string; label: string };

/**
 * Dropdown pilihan ganda untuk form GET biasa.
 * Setiap pilihan adalah checkbox `name={name}`, jadi nilai terkirim sebagai `?name=A&name=B`
 * tanpa perlu JavaScript tambahan saat submit. Pilihan yang tersembunyi oleh pencarian tetap ikut terkirim.
 */
export function MultiSelect({
  name,
  options,
  defaultValue,
  allLabel,
  searchPlaceholder = "Cari…",
}: {
  name: string;
  options: (string | MultiOption)[];
  defaultValue: string[];
  /** Teks saat tidak ada yang dipilih, mis. "Semua CS". */
  allLabel: string;
  searchPlaceholder?: string;
}) {
  const opts: MultiOption[] = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  // Nilai terpilih yang tidak ada di daftar (mis. data master berubah) tetap ditampilkan supaya bisa dilepas.
  for (const v of defaultValue) if (!opts.some((o) => o.value === v)) opts.push({ value: v, label: v });

  const defaultKey = defaultValue.join("\u0000");
  const [syncedKey, setSyncedKey] = useState(defaultKey);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(defaultValue));
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  const listId = useId();

  // Filter berubah lewat navigasi (mis. tombol Reset) → ikuti nilai baru dari URL.
  if (syncedKey !== defaultKey) {
    setSyncedKey(defaultKey);
    setSelected(new Set(defaultValue));
  }

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape") return;
      if (e instanceof MouseEvent && ref.current?.contains(e.target as Node)) return;
      ref.current?.removeAttribute("open");
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const toggle = (v: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });

  const picked = opts.filter((o) => selected.has(o.value));
  const summary =
    picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : `${picked.length} dipilih`;
  const q = search.trim().toLowerCase();
  const showSearch = opts.length > 8;

  return (
    <details
      ref={ref}
      className="group relative"
      onToggle={(e) => {
        const isOpen = e.currentTarget.open;
        setOpen(isOpen);
        if (!isOpen) setSearch("");
      }}
    >
      <summary
        className={cn(
          "flex h-9 w-full cursor-pointer list-none items-center gap-2 rounded-lg border border-input bg-background pr-8 pl-2.5 text-sm outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 [&::-webkit-details-marker]:hidden",
          picked.length === 0 && "text-muted-foreground",
        )}
        title={picked.map((p) => p.label).join(", ") || undefined}
        aria-controls={listId}
      >
        <span className="truncate">{summary}</span>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>

      <div className="absolute top-full left-0 z-30 mt-1 w-full min-w-60 rounded-lg border bg-popover text-popover-foreground shadow-lg">
        {showSearch && (
          <div className="relative border-b p-1.5">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              // Enter di kotak cari jangan sampai men-submit form filter.
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-8 w-full rounded-md bg-transparent pr-2 pl-8 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
        )}

        <div id={listId} role="group" aria-label={allLabel} className="max-h-64 overflow-y-auto p-1">
          {opts.map((o) => {
            const on = selected.has(o.value);
            const hidden = !!q && !o.label.toLowerCase().includes(q);
            return (
              <label
                key={o.value}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted",
                  hidden && "hidden",
                )}
              >
                <input
                  type="checkbox"
                  name={name}
                  value={o.value}
                  checked={on}
                  onChange={() => toggle(o.value)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded border border-input peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50",
                    on && "border-primary bg-primary text-primary-foreground",
                  )}
                  aria-hidden
                >
                  {on && <Check className="size-3" />}
                </span>
                <span className="truncate">{o.label}</span>
              </label>
            );
          })}
          {q && !opts.some((o) => o.label.toLowerCase().includes(q)) && (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Tidak ada yang cocok.</p>
          )}
        </div>

        <div className="flex items-center justify-between border-t px-2.5 py-1.5 text-xs text-muted-foreground">
          <span className="tabular">{picked.length ? `${picked.length} dipilih` : "Belum ada yang dipilih"}</span>
          {picked.length > 0 && (
            <button type="button" onClick={() => setSelected(new Set())} className="font-medium text-primary hover:underline">
              Kosongkan
            </button>
          )}
        </div>
      </div>
    </details>
  );
}

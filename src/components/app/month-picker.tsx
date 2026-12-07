"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { formatMonth } from "@/lib/format";

export function MonthPicker({ months, value }: { months: string[]; value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const options = months.includes(value) ? months : [value, ...months];

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Pilih bulan</span>
      {pending ? (
        <Loader2 className="pointer-events-none absolute left-2.5 size-4 animate-spin text-muted-foreground" aria-hidden />
      ) : (
        <CalendarDays className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden />
      )}
      <select
        value={value}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          next.set("bulan", e.target.value);
          startTransition(() => router.push(`${pathname}?${next.toString()}`));
        }}
        className="h-9 appearance-none rounded-lg border border-input bg-background pr-8 pl-8 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        {options.map((m) => (
          <option key={m} value={m}>
            {formatMonth(m)}
          </option>
        ))}
      </select>
      <svg className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" viewBox="0 0 16 16" aria-hidden>
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </label>
  );
}

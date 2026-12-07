"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatAxisCompact, formatDate, formatNumber, formatRupiah } from "@/lib/format";

type Point = { hari: number; tanggal: string } & Record<string, number | string>;

type Props = {
  data: Point[];
  dataKey: string;
  /** Nama ukuran, untuk tooltip & label aksesibilitas, mis. "Omset" */
  label: string;
  format: "rupiah" | "number";
  height?: number;
};

function fmt(format: Props["format"], v: number) {
  return format === "rupiah" ? formatRupiah(v) : formatNumber(v);
}

function ChartTooltip({
  active,
  payload,
  label,
  format,
}: TooltipContentProps<number, string> & { label?: string; format: Props["format"] }) {
  const p = payload?.[0];
  if (!active || !p) return null;
  const point = p.payload as Point;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground">{formatDate(point.tanggal)}</p>
      <p className="mt-0.5 flex items-center gap-2 font-medium text-popover-foreground">
        <span className="size-2 rounded-[2px] bg-chart-1" aria-hidden />
        {label}: <span className="tabular">{fmt(format, Number(p.value ?? 0))}</span>
      </p>
    </div>
  );
}

/** Grafik batang satu seri per hari dalam sebulan. */
export function DailyBarChart({ data, dataKey, label, format, height = 240 }: Props) {
  const total = data.reduce((s, d) => s + Number(d[dataKey] ?? 0), 0);
  return (
    <div
      role="img"
      aria-label={`${label} per hari, total ${fmt(format, total)}`}
      style={{ height }}
      className="w-full"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
          <XAxis
            dataKey="hari"
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            minTickGap={12}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={48}
            allowDecimals={false}
            tickFormatter={(v: number) => formatAxisCompact(v)}
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
          />
          <Tooltip
            cursor={{ fill: "var(--accent)", opacity: 0.6 }}
            content={(props) => (
              <ChartTooltip {...(props as TooltipContentProps<number, string>)} label={label} format={format} />
            )}
          />
          <Bar
            dataKey={dataKey}
            name={label}
            fill="var(--chart-1)"
            radius={[4, 4, 0, 0]}
            maxBarSize={18}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

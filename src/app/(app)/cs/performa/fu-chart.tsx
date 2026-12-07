"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import { formatDate, formatNumber } from "@/lib/format";
import type { FuHarian } from "@/lib/queries/cs";

function ChartTooltip({ active, payload }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as FuHarian;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="text-muted-foreground">{formatDate(p.tanggal)}</p>
      <p className="mt-1 flex items-center gap-2 text-popover-foreground">
        <span className="size-2 rounded-[2px] bg-chart-3" aria-hidden /> Positif:
        <span className="font-medium tabular">{formatNumber(p.positif)}</span>
      </p>
      <p className="mt-0.5 flex items-center gap-2 text-popover-foreground">
        <span className="size-2 rounded-[2px] bg-chart-2" aria-hidden /> Negatif:
        <span className="font-medium tabular">{formatNumber(p.negatif)}</span>
      </p>
    </div>
  );
}

/** Follow up per hari, ditumpuk positif + negatif. */
export function FuHarianChart({ data, height = 240 }: { data: FuHarian[]; height?: number }) {
  const pos = data.reduce((s, d) => s + d.positif, 0);
  const neg = data.reduce((s, d) => s + d.negatif, 0);
  const points = data.map((d) => ({ ...d, hari: Number(d.tanggal.slice(8, 10)) }));
  return (
    <div>
      <div
        role="img"
        aria-label={`Follow up per hari: ${formatNumber(pos)} positif, ${formatNumber(neg)} negatif`}
        style={{ height }}
        className="w-full"
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={4}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="hari"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={8}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={36}
              allowDecimals={false}
              tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            />
            <Tooltip
              cursor={{ fill: "var(--accent)", opacity: 0.6 }}
              content={(props) => <ChartTooltip {...(props as TooltipContentProps<number, string>)} />}
            />
            <Bar dataKey="positif" name="Positif" stackId="fu" fill="var(--chart-3)" maxBarSize={22} isAnimationActive={false} />
            <Bar
              dataKey="negatif"
              name="Negatif"
              stackId="fu"
              fill="var(--chart-2)"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-chart-3" aria-hidden /> Positif
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-chart-2" aria-hidden /> Negatif
        </li>
      </ul>
    </div>
  );
}

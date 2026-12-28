import React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BatchSeries, InterpolatedPoint } from "../types/ir";

interface PRChartProps {
  title: string;
  series: BatchSeries[];
  rawCurve?: InterpolatedPoint[];
}

const LINE_COLORS = [
  "var(--accent-teal)",
  "var(--accent-amber)",
  "var(--accent-ember)",
  "var(--ink-primary)",
];

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: "var(--bg-popover)",
  border: "1px solid var(--border-strong)",
  borderRadius: "10px",
  color: "var(--ink-primary)",
  boxShadow: "var(--shadow-popover)",
  fontFamily: "var(--font-mono)",
  fontSize: "11px",
};

export const PRChart: React.FC<PRChartProps> = ({ title, series, rawCurve }) => {
  const rows = Array.from({ length: 11 }, (_, idx) => {
    const recall = idx / 10;
    const entry: Record<string, number> = { recall };
    series.forEach((s, sIdx) => {
      entry[`s${sIdx}`] = s.interpolated_11pt[idx]?.precision ?? 0;
    });
    return entry;
  });

  return (
    <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5">
        <h3 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
          {title}
        </h3>
        <div className="flex flex-wrap gap-3 font-mono text-xs tabular-nums">
          {series.map((s, idx) => (
            <span
              key={s.label}
              className="flex items-center gap-1.5 text-[var(--ink-primary)]"
            >
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: LINE_COLORS[idx % LINE_COLORS.length] }}
              />
              {s.label}: <strong>MAP@11 = {s.mean_ap_11pt.toFixed(3)}</strong>
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div
          className={
            rawCurve && rawCurve.length > 0 ? "h-72 lg:col-span-7" : "h-72 lg:col-span-12"
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 10, right: 20, bottom: 18, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
              <XAxis
                dataKey="recall"
                stroke="var(--border-strong)"
                tickFormatter={(v) => Number(v).toFixed(1)}
                label={{
                  value: "Recall (Rappel)",
                  position: "insideBottom",
                  offset: -10,
                  fontSize: 11,
                  fill: "var(--ink-secondary)",
                }}
                tick={{ fontSize: 11, fill: "var(--ink-secondary)" }}
              />
              <YAxis
                domain={[0, 1.05]}
                stroke="var(--border-strong)"
                tickFormatter={(v) => Number(v).toFixed(1)}
                label={{
                  value: "Precision",
                  angle: -90,
                  position: "insideLeft",
                  fontSize: 11,
                  fill: "var(--ink-secondary)",
                }}
                tick={{ fontSize: 11, fill: "var(--ink-secondary)" }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{ color: "var(--ink-primary)" }}
                labelStyle={{ color: "var(--ink-secondary)", marginBottom: "4px" }}
                formatter={(val) => Number(val).toFixed(4)}
                labelFormatter={(lbl) => `Recall = ${Number(lbl).toFixed(1)}`}
              />
              <Legend
                verticalAlign="top"
                height={28}
                wrapperStyle={{ fontSize: 11, color: "var(--ink-secondary)" }}
              />
              {series.map((s, idx) => (
                <Line
                  key={s.label}
                  type="monotone"
                  dataKey={`s${idx}`}
                  name={s.label}
                  stroke={LINE_COLORS[idx % LINE_COLORS.length]}
                  strokeWidth={2.4}
                  dot={{ r: 3.5 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {rawCurve && rawCurve.length > 0 && (
          <div className="h-72 lg:col-span-5">
            <div className="mb-1 text-xs font-semibold text-[var(--ink-secondary)]">
              Raw Stepwise Curve (Uninterpolated)
            </div>
            <ResponsiveContainer width="100%" height="90%">
              <LineChart data={rawCurve} margin={{ top: 8, right: 16, bottom: 18, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                <XAxis
                  dataKey="recall"
                  type="number"
                  domain={[0, 1]}
                  stroke="var(--border-strong)"
                  tickFormatter={(v) => Number(v).toFixed(1)}
                  tick={{ fontSize: 11, fill: "var(--ink-secondary)" }}
                />
                <YAxis
                  domain={[0, 1.05]}
                  stroke="var(--border-strong)"
                  tickFormatter={(v) => Number(v).toFixed(1)}
                  tick={{ fontSize: 11, fill: "var(--ink-secondary)" }}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: "var(--ink-primary)" }}
                  labelStyle={{ color: "var(--ink-secondary)", marginBottom: "4px" }}
                  formatter={(val) => Number(val).toFixed(4)}
                />
                <Line
                  type="linear"
                  dataKey="precision"
                  name="Raw Precision"
                  stroke="var(--ink-secondary)"
                  strokeWidth={1.8}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
};

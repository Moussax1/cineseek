import React, { useState } from "react";
import type { SearchHit } from "../types/ir";

interface CosineAnglePlotProps {
  hits: SearchHit[];
  onExplainDoc?: (docId: string) => void;
}

export const CosineAnglePlot: React.FC<CosineAnglePlotProps> = ({
  hits,
  onExplainDoc,
}) => {
  const topHits = hits.slice(0, 8).filter((h) => h.angle_deg !== null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);

  if (topHits.length === 0) {
    return null;
  }

  const ox = 44;
  const oy = 232;
  const baseRadius = 182;

  const angles = topHits.map((h) => h.angle_deg ?? 90);
  const minRaw = Math.min(...angles);
  const maxRaw = Math.max(...angles);
  const zoomMin = Math.max(0, Math.floor(minRaw - 2));
  const zoomMax = Math.min(90, Math.ceil(maxRaw + 2));
  const rangeMin = zoomed ? zoomMin : 0;
  const rangeMax = zoomed ? Math.max(zoomMin + 4, zoomMax) : 90;
  const rangeSpan = Math.max(1, rangeMax - rangeMin);

  const mapAngleToDeg = (deg: number) => ((deg - rangeMin) / rangeSpan) * 90;

  const angleTicks = zoomed
    ? Array.from({ length: 5 }, (_, i) =>
        Math.round((rangeMin + (rangeSpan * i) / 4) * 10) / 10
      )
    : [0, 15, 30, 45, 60, 75, 90];

  const activeHit = topHits.find((h) => h.doc_id === hoveredId) ?? topHits[0];

  return (
    <section
      aria-label="VSM Cosine Angle Visualizer"
      className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h2 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
            Optical Cosine Protractor
          </h2>
          <p className="text-xs text-[var(--ink-secondary)]">
            {zoomed
              ? `Zoomed arc ${rangeMin.toFixed(0)}°–${rangeMax.toFixed(0)}°; retrieved documents fanned across quadrant`
              : "Query vector q at 0°; retrieved documents plotted at theta = arccos(SIM(d, q))"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
            role="group"
            aria-label="Protractor arc scale"
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className={`ux-press rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                !zoomed
                  ? "bg-[var(--accent-teal)] text-[var(--ink-on-teal)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Full 0°–90°
            </button>
            <button
              type="button"
              onClick={() => setZoomed(true)}
              className={`ux-press rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                zoomed
                  ? "bg-[var(--accent-teal)] text-[var(--ink-on-teal)]"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              }`}
            >
              Zoomed
            </button>
          </div>
          {activeHit && (
            <div className="max-w-full truncate rounded-full border border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] px-3 py-1 font-mono text-[11px] text-[var(--ink-primary)] tabular-nums">
              <span className="font-semibold text-[var(--accent-teal-ink)]">
                {activeHit.title}
              </span>
              {" · "}SIM {activeHit.score.toFixed(4)}
              {" · "}
              {activeHit.angle_deg?.toFixed(2)}°
            </div>
          )}
        </div>
      </div>

      {/* 60/40 bento row on desktop */}
      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
        <div className="flex justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 lg:col-span-7">
          <svg
            viewBox="0 0 286 260"
            className="h-auto w-full max-w-[390px]"
            role="img"
            aria-label="2D radial optical protractor of document cosine angles from query vector"
          >
            {/* Subtle optical quadrant fill */}
            <path
              d={`M ${ox} ${oy} L ${ox + baseRadius} ${oy} A ${baseRadius} ${baseRadius} 0 0 0 ${ox} ${oy - baseRadius} Z`}
              fill="var(--accent-teal)"
              fillOpacity={0.03}
            />

            {/* Translucent concentric arcs */}
            {[0.25, 0.5, 0.75, 1.0].map((scale) => {
              const r = baseRadius * scale;
              return (
                <path
                  key={scale}
                  d={`M ${ox + r} ${oy} A ${r} ${r} 0 0 0 ${ox} ${oy - r}`}
                  fill="none"
                  stroke="var(--ink-primary)"
                  strokeOpacity={scale === 1 ? 0.16 : 0.09}
                  strokeWidth={scale === 1 ? 1.15 : 0.9}
                  strokeDasharray={scale < 1 ? "3 4" : undefined}
                />
              );
            })}

            {/* Fine degree spokes */}
            {angleTicks.map((tickDeg, i) => {
              const displayDeg = zoomed ? mapAngleToDeg(tickDeg) : tickDeg;
              const rad = (displayDeg * Math.PI) / 180;
              const x2 = ox + baseRadius * Math.cos(rad);
              const y2 = oy - baseRadius * Math.sin(rad);
              const lx = ox + (baseRadius + 15) * Math.cos(rad);
              const ly = oy - (baseRadius + 15) * Math.sin(rad);
              return (
                <g key={`${tickDeg}-${i}`}>
                  <line
                    x1={ox}
                    y1={oy}
                    x2={x2}
                    y2={y2}
                    stroke="var(--ink-primary)"
                    strokeOpacity={displayDeg === 90 ? 0.2 : 0.08}
                    strokeWidth={displayDeg === 90 ? 1.1 : 0.9}
                    strokeDasharray={displayDeg > 0 && displayDeg < 90 ? "2 4" : undefined}
                  />
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    fontSize="9"
                    fill="var(--ink-secondary)"
                    fontFamily="var(--font-mono)"
                  >
                    {Number.isInteger(tickDeg) ? `${tickDeg}°` : `${tickDeg.toFixed(1)}°`}
                  </text>
                </g>
              );
            })}

            {/* Cinema Ember query vector ray at 0 deg */}
            <line
              x1={ox}
              y1={oy}
              x2={ox + baseRadius + 10}
              y2={oy}
              stroke="var(--accent-ember)"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            <polygon
              points={`${ox + baseRadius + 14},${oy} ${ox + baseRadius + 4},${oy - 4} ${ox + baseRadius + 4},${oy + 4}`}
              fill="var(--accent-ember)"
            />
            <text
              x={ox + baseRadius - 22}
              y={oy + 17}
              fontSize="10.5"
              fontWeight="700"
              fill="var(--accent-ember-ink)"
              fontFamily="var(--font-mono)"
            >
              q (0°)
            </text>

            {/* Optical Teal numbered document vector rays (#1 to #8) */}
            {topHits.map((hit, idx) => {
              const rawDeg = hit.angle_deg ?? 90;
              const displayDeg = zoomed ? mapAngleToDeg(rawDeg) : rawDeg;
              const rad = (displayDeg * Math.PI) / 180;
              const r = zoomed
                ? baseRadius - 12 - (idx % 3) * 26 - Math.floor(idx / 3) * 8
                : baseRadius - 10 - idx * 14;
              const tx = ox + r * Math.cos(rad);
              const ty = oy - r * Math.sin(rad);
              const isHovered = activeHit?.doc_id === hit.doc_id;
              const dimmed = hoveredId !== null && !isHovered;

              return (
                <g
                  key={hit.doc_id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(hit.doc_id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onExplainDoc?.(hit.doc_id)}
                >
                  <title>{`#${idx + 1} ${hit.title} (SIM=${hit.score.toFixed(4)}, theta=${rawDeg.toFixed(2)}°)`}</title>
                  <line
                    x1={ox}
                    y1={oy}
                    x2={tx}
                    y2={ty}
                    stroke="var(--accent-teal)"
                    strokeWidth={isHovered ? 2.6 : 1.5}
                    strokeOpacity={isHovered ? 1 : dimmed ? 0.22 : 0.62}
                    strokeLinecap="round"
                    className="transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                  <circle
                    cx={tx}
                    cy={ty}
                    r={isHovered ? 10.5 : 8.5}
                    fill={isHovered ? "var(--accent-teal)" : "var(--bg-surface)"}
                    stroke="var(--accent-teal)"
                    strokeOpacity={dimmed ? 0.45 : 1}
                    strokeWidth={isHovered ? 2 : 1.5}
                    className="transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                  <text
                    x={tx}
                    y={ty + 3}
                    textAnchor="middle"
                    fontSize="8.2"
                    fontWeight="700"
                    fill={isHovered ? "var(--ink-on-teal)" : "var(--accent-teal-ink)"}
                    fillOpacity={dimmed ? 0.5 : 1}
                    fontFamily="var(--font-mono)"
                  >
                    #{idx + 1}
                  </text>
                </g>
              );
            })}

            <circle
              cx={ox}
              cy={oy}
              r={4}
              fill="var(--accent-ember)"
              stroke="var(--bg-elevated)"
              strokeWidth={1.5}
            />
          </svg>
        </div>

        <div className="lg:col-span-5">
          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            {topHits.map((hit, idx) => {
              const isHovered = activeHit?.doc_id === hit.doc_id;
              return (
                <button
                  key={hit.doc_id}
                  type="button"
                  onMouseEnter={() => setHoveredId(hit.doc_id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onFocus={() => setHoveredId(hit.doc_id)}
                  onBlur={() => setHoveredId(null)}
                  onClick={() => onExplainDoc?.(hit.doc_id)}
                  className={`ux-press flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--accent-teal)] ${
                    isHovered
                      ? "bg-[var(--accent-teal-soft)]"
                      : "hover:bg-[var(--bg-surface)]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10.5px] font-bold tabular-nums ${
                        isHovered
                          ? "bg-[var(--accent-teal)] text-[var(--ink-on-teal)]"
                          : "border border-[var(--accent-teal-border)] bg-[var(--bg-surface)] text-[var(--accent-teal-ink)]"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="truncate font-medium text-[var(--ink-primary)]">
                      {hit.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                    <span>{hit.score.toFixed(3)}</span>
                    <span className="w-12 text-right font-semibold text-[var(--ink-primary)]">
                      {hit.angle_deg?.toFixed(1)}°
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

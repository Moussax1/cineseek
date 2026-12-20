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

  if (topHits.length === 0) {
    return null;
  }

  const ox = 44;
  const oy = 232;
  const baseRadius = 182;
  const angleTicks = [0, 15, 30, 45, 60, 75, 90];
  const activeHit = topHits.find((h) => h.doc_id === hoveredId) ?? topHits[0];

  return (
    <section
      aria-label="VSM Cosine Angle Visualizer"
      className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#F0ECE2] pb-3">
        <div>
          <h2 className="font-editorial text-base font-semibold text-[#181715]">
            Optical Cosine Protractor (Ch. 3 Vector Space)
          </h2>
          <p className="text-xs text-[#625D55]">
            Query vector q fixed at 0°; retrieved documents plotted at theta = arccos(SIM(d, q))
          </p>
        </div>
        {activeHit && (
          <div className="rounded-md border border-[#E6E1D6] bg-[#FAF8F4] px-2.5 py-1 font-mono text-xs text-[#181715] tabular-nums">
            <span className="font-semibold text-[#1F6E6C]">{activeHit.title}</span>
            {" · "}SIM {activeHit.score.toFixed(4)}
            {" · "}
            {activeHit.angle_deg?.toFixed(2)}°
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
        <div className="flex justify-center lg:col-span-6">
          <svg
            viewBox="0 0 286 260"
            className="h-auto w-full max-w-[350px]"
            role="img"
            aria-label="2D radial optical protractor of document cosine angles from query vector"
          >
            {/* Protractor concentric dashed arcs */}
            {[0.35, 0.68, 1.0].map((scale) => {
              const r = baseRadius * scale;
              return (
                <path
                  key={scale}
                  d={`M ${ox + r} ${oy} A ${r} ${r} 0 0 0 ${ox} ${oy - r}`}
                  fill="none"
                  stroke="#E6E1D6"
                  strokeWidth={scale === 1 ? 1.2 : 1}
                  strokeDasharray={scale < 1 ? "3 3" : undefined}
                />
              );
            })}

            {/* Fine dashed degree spokes */}
            {angleTicks.map((deg) => {
              const rad = (deg * Math.PI) / 180;
              const x2 = ox + baseRadius * Math.cos(rad);
              const y2 = oy - baseRadius * Math.sin(rad);
              const lx = ox + (baseRadius + 15) * Math.cos(rad);
              const ly = oy - (baseRadius + 15) * Math.sin(rad);
              return (
                <g key={deg}>
                  <line
                    x1={ox}
                    y1={oy}
                    x2={x2}
                    y2={y2}
                    stroke="#ECE7DC"
                    strokeWidth={1}
                    strokeDasharray={deg > 0 && deg < 90 ? "2 3" : undefined}
                  />
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#625D55"
                    fontFamily="var(--font-mono)"
                  >
                    {deg}°
                  </text>
                </g>
              );
            })}

            {/* Orthogonal 90 deg reference axis */}
            <line
              x1={ox}
              y1={oy}
              x2={ox}
              y2={oy - baseRadius - 6}
              stroke="#CFC7B8"
              strokeWidth={1.2}
            />

            {/* Bold Vermilion Query Vector q at 0 deg */}
            <line
              x1={ox}
              y1={oy}
              x2={ox + baseRadius + 10}
              y2={oy}
              stroke="#C84B31"
              strokeWidth={2.75}
            />
            <polygon
              points={`${ox + baseRadius + 13},${oy} ${ox + baseRadius + 4},${oy - 4} ${ox + baseRadius + 4},${oy + 4}`}
              fill="#C84B31"
            />
            <text
              x={ox + baseRadius - 20}
              y={oy + 16}
              fontSize="10.5"
              fontWeight="700"
              fill="#C84B31"
              fontFamily="var(--font-mono)"
            >
              q (0°)
            </text>

            {/* Teal numbered document vector rays (#1 - #8) */}
            {topHits.map((hit, idx) => {
              const deg = hit.angle_deg ?? 90;
              const rad = (deg * Math.PI) / 180;
              const r = baseRadius - 10 - idx * 14;
              const tx = ox + r * Math.cos(rad);
              const ty = oy - r * Math.sin(rad);
              const isHovered = activeHit?.doc_id === hit.doc_id;
              const rayColor = isHovered ? "#114B49" : "#1F6E6C";

              return (
                <g
                  key={hit.doc_id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(hit.doc_id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onExplainDoc?.(hit.doc_id)}
                >
                  <title>{`#${idx + 1} ${hit.title} (SIM=${hit.score.toFixed(4)}, theta=${deg.toFixed(2)}°)`}</title>
                  <line
                    x1={ox}
                    y1={oy}
                    x2={tx}
                    y2={ty}
                    stroke={rayColor}
                    strokeWidth={isHovered ? 2.6 : 1.6}
                    strokeOpacity={isHovered ? 1 : 0.68}
                    className="transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                  <circle
                    cx={tx}
                    cy={ty}
                    r={isHovered ? 10.5 : 8.5}
                    fill={rayColor}
                    stroke="#FFFFFF"
                    strokeWidth={1.6}
                    className="transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
                  />
                  <text
                    x={tx}
                    y={ty + 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="#FFFFFF"
                    fontFamily="var(--font-mono)"
                  >
                    #{idx + 1}
                  </text>
                </g>
              );
            })}

            <circle cx={ox} cy={oy} r={3.5} fill="#181715" />
          </svg>
        </div>

        <div className="lg:col-span-6">
          <div className="divide-y divide-[#F0ECE2] overflow-hidden rounded-lg border border-[#E6E1D6]">
            {topHits.map((hit, idx) => {
              const isHovered = activeHit?.doc_id === hit.doc_id;
              return (
                <button
                  key={hit.doc_id}
                  type="button"
                  onMouseEnter={() => setHoveredId(hit.doc_id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onExplainDoc?.(hit.doc_id)}
                  className={`ux-press flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs ${
                    isHovered ? "bg-[#F3F8F7]" : "bg-white hover:bg-[#FAF8F4]"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold text-white ${
                        isHovered ? "bg-[#114B49]" : "bg-[#1F6E6C]"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="truncate font-medium text-[#181715]">
                      {hit.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 font-mono text-[#625D55] tabular-nums">
                    <span>SIM {hit.score.toFixed(3)}</span>
                    <span className="w-14 text-right font-semibold text-[#181715]">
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

import React from "react";
import type { RetrievalModel, SearchHit } from "../types/ir";

interface ResultCardProps {
  hit: SearchHit;
  rank: number;
  model: RetrievalModel;
  ranked: boolean;
  onExplain: (docId: string, model: RetrievalModel, title: string) => void;
  onInspectDoc: (docId: string) => void;
}

function renderHighlightedSnippet(snippet: string, matchedTerms: string[]): React.ReactNode {
  if (matchedTerms.length === 0) return snippet;
  const prefixes = matchedTerms
    .map((t) => (t.length >= 4 ? t.slice(0, 4) : t))
    .filter(Boolean);
  if (prefixes.length === 0) return snippet;

  const escaped = prefixes.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(\\b(?:${escaped.join("|")})[a-z0-9]*)`, "gi");
  const parts = snippet.split(regex);

  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="rounded bg-[#FEF3C7] px-0.5 text-[#181715]">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const ResultCard: React.FC<ResultCardProps> = ({
  hit,
  rank,
  model,
  ranked,
  onExplain,
  onInspectDoc,
}) => {
  const meterColor =
    model === "vsm"
      ? "bg-[#1F6E6C]"
      : model === "fuzzy"
      ? "bg-[#B9781A]"
      : "bg-[#C84B31]";
  const scorePct = Math.max(0, Math.min(100, hit.score * 100));

  return (
    <article
      className="ux-card ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4 hover:border-[#CFC7B8]"
      style={{ animationDelay: `${Math.min(Math.max(rank - 1, 0), 7) * 35}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              className={`rounded px-1.5 py-0.5 font-mono font-semibold tabular-nums ${
                ranked
                  ? "bg-[#181715] text-white"
                  : "border border-[#C84B31]/30 bg-[#FDF0ED] text-[#8F2E1A]"
              }`}
            >
              {ranked ? `#${rank}` : "Unranked"}
            </span>
            <span className="font-mono text-[#625D55]">{hit.doc_id}</span>
            {hit.year && (
              <span className="rounded border border-[#E6E1D6] bg-[#FAF8F4] px-1.5 py-0.5 font-mono text-[#625D55]">
                {hit.year}
              </span>
            )}
          </div>
          <h3 className="font-editorial mt-2 text-base leading-snug font-semibold text-[#181715]">
            {hit.title}
          </h3>
        </div>

        <div className="shrink-0 text-right font-mono tabular-nums">
          <div
            className={`text-xs font-semibold ${
              model === "vsm"
                ? "text-[#1F6E6C]"
                : model === "fuzzy"
                ? "text-[#8C580D]"
                : "text-[#C84B31]"
            }`}
          >
            {model === "vsm"
              ? `SIM ${hit.score.toFixed(4)}`
              : model === "fuzzy"
              ? `RSV ${hit.score.toFixed(4)}`
              : "RSV 1"}
          </div>
          {hit.angle_deg !== null && (
            <span className="mt-1 inline-block rounded border border-[#E6E1D6] bg-[#FAF8F4] px-1.5 py-0.5 text-[11px] text-[#181715]">
              {hit.angle_deg.toFixed(1)}°
            </span>
          )}
        </div>
      </div>

      {ranked && (
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE4]">
          <div
            className={`ux-meter h-full rounded-full transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${meterColor}`}
            style={{ width: `${scorePct}%` }}
          />
        </div>
      )}

      {hit.genres.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1">
          {hit.genres.slice(0, 4).map((g) => (
            <span
              key={g}
              className="rounded border border-[#E6E1D6] bg-[#FAF8F4] px-1.5 py-0.5 text-[11px] font-medium text-[#625D55]"
            >
              {g}
            </span>
          ))}
        </div>
      )}

      <p className="mt-2.5 text-xs leading-relaxed text-[#43403A]">
        {renderHighlightedSnippet(hit.snippet, hit.matched_terms)}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0ECE2] pt-2.5">
        <button
          type="button"
          onClick={() => onExplain(hit.doc_id, model, hit.title)}
          className="ux-press min-h-[34px] rounded-md border border-[#E6E1D6] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-[#181715] hover:border-[#1F6E6C] hover:text-[#1F6E6C] focus-visible:outline-2 focus-visible:outline-[#C84B31]"
        >
          Explain Score →
        </button>
        <button
          type="button"
          onClick={() => onInspectDoc(hit.doc_id)}
          className="ux-press min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium text-[#625D55] hover:bg-[#F6F4EF] hover:text-[#181715] focus-visible:outline-2 focus-visible:outline-[#C84B31]"
        >
          Inspect Doc
        </button>
      </div>
    </article>
  );
};

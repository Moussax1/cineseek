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
      <mark
        key={idx}
        className="rounded bg-[var(--accent-amber-soft)] px-0.5 text-[var(--ink-primary)] ring-1 ring-[var(--accent-amber)]/30"
      >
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
      ? "bg-[var(--accent-teal)]"
      : model === "fuzzy"
      ? "bg-[var(--accent-amber)]"
      : "bg-[var(--accent-ember)]";

  const scoreTextClass =
    model === "vsm"
      ? "text-[var(--accent-teal-ink)]"
      : model === "fuzzy"
      ? "text-[var(--accent-amber)]"
      : "text-[var(--accent-ember-ink)]";

  const scorePct = Math.max(0, Math.min(100, hit.score * 100));

  return (
    <article
      className="ux-card ux-enter group relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 backdrop-blur-md hover:border-[var(--border-strong)]"
      style={{ animationDelay: `${Math.min(Math.max(rank - 1, 0), 7) * 35}ms` }}
    >
      {/* Subtle top sheen on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--ink-primary)]/20 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono font-semibold tabular-nums ${
                ranked
                  ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                  : "border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] text-[var(--accent-ember-ink)]"
              }`}
            >
              {ranked ? `#${rank}` : "Unranked"}
            </span>
            <span className="font-mono text-[var(--ink-secondary)]">{hit.doc_id}</span>
            {hit.year && (
              <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[var(--ink-secondary)] tabular-nums">
                {hit.year}
              </span>
            )}
          </div>
          <h3 className="font-editorial mt-2 text-base leading-snug font-semibold text-[var(--ink-primary)]">
            {hit.title}
          </h3>
        </div>

        <div className="shrink-0 text-right font-mono tabular-nums">
          <div className={`text-xs font-semibold ${scoreTextClass}`}>
            {model === "vsm"
              ? `SIM ${hit.score.toFixed(4)}`
              : model === "fuzzy"
              ? `RSV ${hit.score.toFixed(4)}`
              : "RSV 1"}
          </div>
          {hit.angle_deg !== null && (
            <span className="mt-1 inline-block rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10.5px] text-[var(--ink-primary)]">
              {hit.angle_deg.toFixed(1)}°
            </span>
          )}
        </div>
      </div>

      {ranked && (
        <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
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
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink-secondary)]"
            >
              {g}
            </span>
          ))}
        </div>
      )}

      <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
        {renderHighlightedSnippet(hit.snippet, hit.matched_terms)}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2.5">
        <button
          type="button"
          onClick={() => onExplain(hit.doc_id, model, hit.title)}
          className="ux-press min-h-[32px] rounded-md border border-transparent px-2 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-teal-border)] hover:bg-[var(--accent-teal-soft)] hover:text-[var(--accent-teal-ink)] focus-visible:outline-2 focus-visible:outline-[var(--accent-ember)]"
        >
          Explain Score →
        </button>
        <button
          type="button"
          onClick={() => onInspectDoc(hit.doc_id)}
          className="ux-press min-h-[32px] rounded-md px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-ember)]"
        >
          Inspect
        </button>
      </div>
    </article>
  );
};

import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { ExplainNode, ExplainResponse } from "../types/ir";

interface ExplainDrawerProps {
  open: boolean;
  loading: boolean;
  error: string | null;
  data: ExplainResponse | null;
  docTitle: string;
  onClose: () => void;
}

const NODE_STYLE: Record<ExplainNode["node_type"], string> = {
  AND: "border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]",
  OR: "border-[var(--accent-amber)]/40 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]",
  NOT: "border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] text-[var(--accent-ember-ink)]",
  TERM: "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]",
};

const TreeBranch: React.FC<{ node: ExplainNode; depth?: number }> = ({
  node,
  depth = 0,
}) => {
  const isOov = node.node_type === "TERM" && node.in_vocab === false;
  const isPruned = /pruned|stopword/i.test(node.label);

  return (
    <div className="flex flex-col items-start">
      <div
        className={`inline-flex flex-wrap items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
          isPruned
            ? "border-dashed border-[var(--accent-amber)]/50 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]"
            : NODE_STYLE[node.node_type]
        }`}
      >
        <span className="font-mono font-semibold">{node.label}</span>
        <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--ink-primary)] tabular-nums">
          {node.value.toFixed(4)}
        </span>
        {isOov && (
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-secondary)]">
            OOV 0.0
          </span>
        )}
        {isPruned && (
          <span className="rounded-full border border-[var(--accent-amber)]/35 bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-amber)]">
            Pruned
          </span>
        )}
      </div>

      {node.children.length > 0 && (
        <div className="mt-2.5 ml-5 flex flex-col gap-2.5 border-l border-[var(--border-strong)] pl-4">
          {node.children.map((child, idx) => (
            <TreeBranch key={`${depth}-${idx}-${child.label}`} node={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
};

export const ExplainDrawer: React.FC<ExplainDrawerProps> = ({
  open,
  loading,
  error,
  data,
  docTitle,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const equationLine =
    data?.model === "vsm"
      ? `SIM(D, q) = dot(D, q) / (||D||2 * ||q||2) = ${data.score.toFixed(4)}`
      : data?.model === "fuzzy"
      ? `RSV_fuzzy(D, q) via min (AND), max (OR), 1 - w (NOT) = ${data.score.toFixed(4)}`
      : data
      ? `RSV_boolean(D, q) in {0, 1} = ${data.score.toFixed(0)}`
      : "";

  return createPortal(
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-[60] flex justify-end transition-[visibility] ${
        open
          ? "visible pointer-events-auto duration-250"
          : "invisible pointer-events-none duration-120"
      }`}
    >
      <div
        className={`fixed inset-0 bg-black/50 backdrop-blur-[2px] transition-opacity ${
          open
            ? "opacity-100 duration-220 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "opacity-0 duration-115 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Score X-Ray Explanation"
        className={`relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-canvas)] shadow-[var(--shadow-popover)] transition-transform will-change-transform ${
          open
            ? "translate-x-0 duration-260 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "translate-x-full duration-120 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
      >
        <div className="flex items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
          <div className="min-w-0 pr-3">
            <p className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
              Score X-Ray Breakdown
            </p>
            <h2 className="font-editorial mt-0.5 truncate text-lg font-semibold text-[var(--ink-primary)]">
              {docTitle}
            </h2>
            {equationLine && (
              <div className="mt-2 inline-block max-w-full overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-primary)] tabular-nums">
                {equationLine}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation drawer"
            className="ux-press flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div
          className={`flex-1 overflow-auto p-5 transition-opacity delay-[40ms] ${
            open ? "opacity-100 duration-200" : "opacity-0 duration-100"
          }`}
        >
          {loading && (
            <p className="text-sm text-[var(--ink-secondary)]">
              Computing term weights and AST breakdown...
            </p>
          )}

          {error && (
            <div className="rounded-xl border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] p-3 text-sm text-[var(--accent-ember-ink)]">
              {error}
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                  <div className="text-[11px] font-medium text-[var(--ink-secondary)]">Model</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)] uppercase">
                    {data.model}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                  <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                    Final Score
                  </div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[var(--accent-teal-ink)] tabular-nums">
                    {data.score.toFixed(4)}
                  </div>
                </div>
                {data.angle_deg !== null && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                    <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                      Angle theta
                    </div>
                    <div className="mt-1 font-mono text-sm font-semibold text-[var(--ink-primary)] tabular-nums">
                      {data.angle_deg.toFixed(2)}°
                    </div>
                  </div>
                )}
                {data.doc_norm !== null && (
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3">
                    <div className="text-[11px] font-medium text-[var(--ink-secondary)]">
                      ||D||2 / ||q||2
                    </div>
                    <div className="mt-1 font-mono text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
                      {data.doc_norm.toFixed(2)} / {data.query_norm?.toFixed(2)}
                    </div>
                  </div>
                )}
              </div>

              {data.warnings.length > 0 && (
                <div className="rounded-xl border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber)]">
                  <div className="font-semibold">Pruned Stopwords and Query Notices</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--ink-primary)]">
                    {data.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {data.model === "vsm" && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Term-by-Term TF-IDF and Cosine Contribution
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Term</th>
                          <th className="px-3 py-2 font-medium">tf(D)</th>
                          <th className="px-3 py-2 font-medium">df</th>
                          <th className="px-3 py-2 font-medium">idf</th>
                          <th className="px-3 py-2 font-medium">w(D)</th>
                          <th className="px-3 py-2 font-medium">w(q)</th>
                          <th className="px-3 py-2 font-medium">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {data.vsm_terms.map((row) => (
                          <tr key={row.term} className="hover:bg-[var(--bg-elevated)]/60">
                            <td className="px-3 py-2 font-mono font-semibold text-[var(--ink-primary)]">
                              {row.term}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--ink-secondary)]">
                              {row.tf_doc}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--ink-secondary)]">
                              {row.df}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--ink-secondary)]">
                              {row.idf.toFixed(3)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--ink-primary)]">
                              {row.w_doc.toFixed(3)}
                            </td>
                            <td className="px-3 py-2 font-mono text-[var(--ink-primary)]">
                              {row.w_query.toFixed(3)}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                                  <div
                                    className="ux-meter h-full rounded-full bg-[var(--accent-teal)] transition-all duration-300"
                                    style={{ width: `${Math.min(100, row.contribution_pct)}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[var(--ink-primary)]">
                                  {row.contribution_pct.toFixed(1)}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {data.model !== "vsm" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                      {data.model === "fuzzy"
                        ? "Fuzzy Logic Operator Tree (min / max / 1 - w)"
                        : "Strict Boolean Operator Tree (AND / OR / NOT)"}
                    </h3>
                    <div className="flex items-center gap-2 text-[10.5px] font-medium text-[var(--ink-secondary)]">
                      <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--accent-amber)]/50 bg-[var(--accent-amber-soft)] px-2 py-0.5 text-[var(--accent-amber)]">
                        Pruned stopword
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5">
                        OOV 0.0
                      </span>
                    </div>
                  </div>
                  <div className="overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                    {data.ast_tree ? (
                      <TreeBranch node={data.ast_tree} />
                    ) : (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Empty AST after stopword pruning.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body
  );
};

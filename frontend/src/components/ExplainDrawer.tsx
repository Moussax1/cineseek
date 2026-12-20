import React, { useEffect } from "react";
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
  AND: "border-[#1F6E6C]/40 bg-[#EFF7F6] text-[#144D4B]",
  OR: "border-[#B9781A]/40 bg-[#FEF6E8] text-[#7C4A03]",
  NOT: "border-[#C84B31]/40 bg-[#FDF0ED] text-[#8F2E1A]",
  TERM: "border-[#E6E1D6] bg-white text-[#181715]",
};

const TreeBranch: React.FC<{ node: ExplainNode; depth?: number }> = ({
  node,
  depth = 0,
}) => {
  return (
    <div className="flex flex-col items-start">
      <div
        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs shadow-2xs ${NODE_STYLE[node.node_type]}`}
      >
        <span className="font-mono font-semibold">{node.label}</span>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-[#181715] tabular-nums">
          {node.value.toFixed(4)}
        </span>
        {node.node_type === "TERM" && node.in_vocab === false && (
          <span className="rounded-full bg-[#F6F4EF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#625D55]">
            OOV 0.0
          </span>
        )}
      </div>

      {node.children.length > 0 && (
        <div className="mt-2.5 ml-5 flex flex-col gap-2.5 border-l-2 border-[#D8D1C3] pl-4">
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

  if (!open) {
    // Keep mounted for interruptible open/close transitions (#17, #18)
  }

  const equationLine =
    data?.model === "vsm"
      ? `SIM(D, q) = dot(D, q) / (||D||2 * ||q||2) = ${data.score.toFixed(4)}`
      : data?.model === "fuzzy"
      ? `RSV_fuzzy(D, q) via min (AND), max (OR), 1 - w (NOT) = ${data.score.toFixed(4)}`
      : data
      ? `RSV_boolean(D, q) in {0, 1} = ${data.score.toFixed(0)}`
      : "";

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 flex justify-end transition-[visibility] ${
        open
          ? "visible pointer-events-auto duration-250"
          : "invisible pointer-events-none duration-120"
      }`}
    >
      <div
        className={`fixed inset-0 bg-[#181715]/35 backdrop-blur-[2px] transition-opacity ${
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
        className={`relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#E6E1D6] bg-white shadow-2xl transition-transform will-change-transform ${
          open
            ? "translate-x-0 duration-260 ease-[cubic-bezier(0.16,1,0.3,1)]"
            : "translate-x-full duration-120 ease-[cubic-bezier(0.7,0,0.84,0)]"
        }`}
      >
        <div className="flex items-start justify-between border-b border-[#E6E1D6] bg-[#FAF8F4] px-5 py-4">
          <div className="min-w-0 pr-3">
            <p className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Score X-Ray Breakdown
            </p>
            <h2 className="font-editorial mt-0.5 truncate text-lg font-semibold text-[#181715]">
              {docTitle}
            </h2>
            {equationLine && (
              <div className="mt-2 inline-block rounded border border-[#E6E1D6] bg-white px-2.5 py-1 font-mono text-[11px] text-[#181715] tabular-nums">
                {equationLine}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation drawer"
            className="ux-press flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E6E1D6] bg-white text-[#181715] hover:bg-[#F6F4EF]"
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
            <p className="text-sm text-[#625D55]">Computing term weights and AST breakdown...</p>
          )}

          {error && (
            <div className="rounded-lg border border-[#C84B31]/30 bg-[#FDF0ED] p-3 text-sm text-[#8F2E1A]">
              {error}
            </div>
          )}

          {!loading && !error && data && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                  <div className="text-[11px] font-medium text-[#625D55]">Model</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[#181715] uppercase">
                    {data.model}
                  </div>
                </div>
                <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                  <div className="text-[11px] font-medium text-[#625D55]">Final Score</div>
                  <div className="mt-1 font-mono text-sm font-semibold text-[#1F6E6C] tabular-nums">
                    {data.score.toFixed(4)}
                  </div>
                </div>
                {data.angle_deg !== null && (
                  <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                    <div className="text-[11px] font-medium text-[#625D55]">Angle theta</div>
                    <div className="mt-1 font-mono text-sm font-semibold text-[#181715] tabular-nums">
                      {data.angle_deg.toFixed(2)}°
                    </div>
                  </div>
                )}
                {data.doc_norm !== null && (
                  <div className="rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3">
                    <div className="text-[11px] font-medium text-[#625D55]">||D||2 / ||q||2</div>
                    <div className="mt-1 font-mono text-xs font-semibold text-[#181715] tabular-nums">
                      {data.doc_norm.toFixed(2)} / {data.query_norm?.toFixed(2)}
                    </div>
                  </div>
                )}
              </div>

              {data.warnings.length > 0 && (
                <div className="rounded-lg border border-[#B9781A]/35 bg-[#FEF6E8] p-3 text-xs text-[#7C4A03]">
                  <div className="font-semibold">Pruned Stopwords & Query Notices:</div>
                  <ul className="mt-1 list-disc pl-4">
                    {data.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {data.model === "vsm" && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-[#181715]">
                    Term-by-Term TF-IDF & Cosine Contribution
                  </h3>
                  <div className="overflow-x-auto rounded-lg border border-[#E6E1D6]">
                    <table className="w-full text-left text-xs tabular-nums">
                      <thead className="bg-[#FAF8F4] text-[#625D55]">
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
                      <tbody className="divide-y divide-[#F0ECE2]">
                        {data.vsm_terms.map((row) => (
                          <tr key={row.term}>
                            <td className="px-3 py-2 font-mono font-semibold text-[#181715]">
                              {row.term}
                            </td>
                            <td className="px-3 py-2 font-mono">{row.tf_doc}</td>
                            <td className="px-3 py-2 font-mono">{row.df}</td>
                            <td className="px-3 py-2 font-mono">{row.idf.toFixed(3)}</td>
                            <td className="px-3 py-2 font-mono">{row.w_doc.toFixed(3)}</td>
                            <td className="px-3 py-2 font-mono">{row.w_query.toFixed(3)}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <div className="h-2 w-20 overflow-hidden rounded-full bg-[#EFECE4]">
                                  <div
                                    className="h-full rounded-full bg-[#1F6E6C] transition-all duration-300"
                                    style={{ width: `${Math.min(100, row.contribution_pct)}%` }}
                                  />
                                </div>
                                <span className="font-mono text-[#181715]">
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
                  <h3 className="text-sm font-semibold text-[#181715]">
                    {data.model === "fuzzy"
                      ? "Fuzzy Logic Operator Tree (min / max / 1 - w)"
                      : "Strict Boolean Operator Tree (AND / OR / NOT)"}
                  </h3>
                  <div className="overflow-auto rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-4">
                    {data.ast_tree ? (
                      <TreeBranch node={data.ast_tree} />
                    ) : (
                      <p className="text-xs text-[#625D55]">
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
    </div>
  );
};

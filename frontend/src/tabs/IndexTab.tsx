import React, { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { api } from "../api/client";
import type {
  IndexConfig,
  MatrixResponse,
  TermDetailResponse,
  TermsPageResponse,
  TraceResponse,
} from "../types/ir";

interface IndexTabProps {
  activeCorpusId: string;
  docCount: number;
  config: IndexConfig;
}

export const IndexTab: React.FC<IndexTabProps> = ({
  activeCorpusId,
  docCount,
  config,
}) => {
  const [sampleText, setSampleText] = useState(
    "A brave robot is retrieving memories on a distant planet while the crew sleeps."
  );
  const [trace, setTrace] = useState<TraceResponse | null>(null);
  const [traceError, setTraceError] = useState<string | null>(null);

  const [termQuery, setTermQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [termsPage, setTermsPage] = useState<TermsPageResponse | null>(null);
  const [selectedTerm, setSelectedTerm] = useState<TermDetailResponse | null>(null);

  const [matrix, setMatrix] = useState<MatrixResponse | null>(null);
  const [matrixMode, setMatrixMode] = useState<"presence" | "tf" | "tfidf">("tfidf");

  useEffect(() => {
    void api
      .tracePipeline(sampleText)
      .then((res) => {
        setTrace(res);
        setTraceError(null);
      })
      .catch((err) => setTraceError(err instanceof Error ? err.message : "Trace failed"));
  }, [config]);

  useEffect(() => {
    setOffset(0);
    setSelectedTerm(null);
  }, [activeCorpusId, config]);

  useEffect(() => {
    void api.listTerms(termQuery, 30, offset).then(setTermsPage);
  }, [termQuery, offset, activeCorpusId, config]);

  useEffect(() => {
    if (docCount <= 25) {
      void api.getMatrix().then(setMatrix).catch(() => setMatrix(null));
    } else {
      setMatrix(null);
    }
  }, [activeCorpusId, docCount, config]);

  const runTrace = async () => {
    try {
      const res = await api.tracePipeline(sampleText);
      setTrace(res);
      setTraceError(null);
    } catch (err) {
      setTraceError(err instanceof Error ? err.message : "Trace failed");
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
              Ch. 2 Visual 5-Step Indexing Pipeline
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Active settings: Stopwords {config.use_stopwords ? "On" : "Off"} · Normalization: {config.normalization}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runTrace()}
            className="ux-press min-h-[36px] rounded-xl bg-[var(--accent-ember)] px-4 py-1.5 text-xs font-semibold text-[var(--ink-on-ember)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)]"
          >
            Trace Text
          </button>
        </div>

        <textarea
          rows={2}
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          aria-label="Sample English text to trace"
          className="mt-3 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-ember)] focus:outline-none"
        />

        {traceError && (
          <p className="mt-2 text-xs text-[var(--accent-ember-ink)]">{traceError}</p>
        )}

        {trace && (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {/* Step 1: Lexical */}
            <div
              className="ux-enter relative flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 backdrop-blur-md"
              style={{ animationDelay: "0ms" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold tracking-wide text-[var(--ink-secondary)]">
                  01 · LEXICAL
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 text-[var(--ink-secondary)]/60 xl:block"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 font-mono text-[11px] leading-relaxed break-words text-[var(--ink-primary)]">
                {trace.lowercased}
              </p>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -right-2.5 hidden h-px w-2 bg-[var(--border-strong)] xl:block"
              />
            </div>

            {/* Step 2: Tokenization */}
            <div
              className="ux-enter relative flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 backdrop-blur-md"
              style={{ animationDelay: "40ms" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold tracking-wide text-[var(--ink-secondary)] tabular-nums">
                  02 · TOKENS ({trace.raw_tokens.length})
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 text-[var(--ink-secondary)]/60 xl:block"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.raw_tokens.map((t, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--ink-primary)]"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -right-2.5 hidden h-px w-2 bg-[var(--border-strong)] xl:block"
              />
            </div>

            {/* Step 3: Stopwords */}
            <div
              className="ux-enter relative flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 backdrop-blur-md"
              style={{ animationDelay: "80ms" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold tracking-wide text-[var(--ink-secondary)] tabular-nums">
                  03 · STOPWORDS (-{trace.removed_stopwords.length})
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 text-[var(--ink-secondary)]/60 xl:block"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.removed_stopwords.length === 0 ? (
                  <span className="text-[var(--ink-secondary)]">None removed</span>
                ) : (
                  trace.removed_stopwords.map((t, i) => (
                    <span
                      key={i}
                      className="rounded-md border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] px-1.5 py-0.5 text-[var(--accent-ember-ink)] line-through opacity-85"
                    >
                      {t}
                    </span>
                  ))
                )}
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -right-2.5 hidden h-px w-2 bg-[var(--border-strong)] xl:block"
              />
            </div>

            {/* Step 4: Normalization */}
            <div
              className="ux-enter relative flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 backdrop-blur-md"
              style={{ animationDelay: "120ms" }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold tracking-wide text-[var(--ink-secondary)]">
                  04 · {trace.config.normalization.toUpperCase()}
                </span>
                <ChevronRight
                  className="hidden h-3.5 w-3.5 text-[var(--ink-secondary)]/60 xl:block"
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.normalized.map((t, i) => {
                  const orig = trace.after_stopwords[i];
                  const changed = orig !== undefined && orig !== t;
                  return (
                    <span
                      key={i}
                      title={changed ? `${orig} -> ${t}` : t}
                      className={`rounded-md border px-1.5 py-0.5 ${
                        changed
                          ? "border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] font-semibold text-[var(--accent-teal-ink)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                      }`}
                    >
                      {t}
                    </span>
                  );
                })}
              </div>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 -right-2.5 hidden h-px w-2 bg-[var(--border-strong)] xl:block"
              />
            </div>

            {/* Step 5: TF Map */}
            <div
              className="ux-enter flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 backdrop-blur-md"
              style={{ animationDelay: "160ms" }}
            >
              <div className="font-mono text-[10.5px] font-semibold tracking-wide text-[var(--ink-secondary)]">
                05 · WEIGHTING (tf)
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px] tabular-nums">
                {Object.entries(trace.tf_map).map(([term, tf]) => (
                  <span
                    key={term}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--ink-primary)]"
                  >
                    {term}: <strong className="text-[var(--accent-teal-ink)]">{tf}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {matrix && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
                Document-Term Matrix (Small Corpus: |C| = {matrix.doc_ids.length} &lt;= 25)
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Ch. 2 Slide 50: Presence (0/1), Frequency (tf), and TF-IDF Weight matrices
              </p>
            </div>
            <div className="flex rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5 text-xs">
              {(
                [
                  { id: "presence", label: "Presence (0/1)" },
                  { id: "tf", label: "TF" },
                  { id: "tfidf", label: "TF-IDF" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMatrixMode(m.id)}
                  className={`ux-press rounded-full px-3 py-1 font-semibold ${
                    matrixMode === m.id
                      ? "bg-[var(--accent-teal)] text-[var(--ink-on-teal)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 max-h-96 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-[var(--ink-secondary)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Doc</th>
                  {matrix.terms.map((t) => (
                    <th key={t} className="px-3 py-2 font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                {matrix.doc_ids.map((docId, rIdx) => (
                  <tr
                    key={docId}
                    className="transition-colors hover:bg-[var(--accent-teal-soft)]/50"
                  >
                    <td className="px-3 py-2 font-semibold text-[var(--ink-primary)]">{docId}</td>
                    {matrix[matrixMode][rIdx].map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3 py-2 transition-colors hover:bg-[var(--accent-teal-soft)] ${
                          val > 0
                            ? "font-semibold text-[var(--accent-teal-ink)]"
                            : "text-[var(--ink-secondary)]/45"
                        }`}
                      >
                        {matrixMode === "tfidf" ? val.toFixed(3) : val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
                Inverted Index Dictionary
              </h2>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                {termsPage
                  ? `${termsPage.total_terms.toLocaleString()} matching terms`
                  : "Loading..."}
              </p>
            </div>
            <input
              type="search"
              value={termQuery}
              onChange={(e) => {
                setOffset(0);
                setTermQuery(e.target.value);
              }}
              placeholder="Filter vocabulary..."
              aria-label="Filter vocabulary"
              className="min-h-[36px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:border-[var(--accent-teal)] focus:outline-none"
            />
          </div>

          <div className="mt-3 max-h-[460px] overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                <tr>
                  <th className="px-3 py-2 font-medium">Term</th>
                  <th className="px-3 py-2 font-medium">df</th>
                  <th className="px-3 py-2 font-medium">idf = log10(|C|/df)</th>
                  <th className="px-3 py-2 font-medium">Postings Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                {termsPage?.items.map((item) => {
                  const active = selectedTerm?.term === item.term;
                  return (
                    <tr
                      key={item.term}
                      onClick={() => void api.getTermDetail(item.term).then(setSelectedTerm)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? "bg-[var(--accent-teal-soft)]"
                          : "hover:bg-[var(--bg-surface)]/80"
                      }`}
                    >
                      <td className="px-3 py-2 font-semibold text-[var(--ink-primary)]">
                        {item.term}
                      </td>
                      <td className="px-3 py-2 text-[var(--ink-secondary)]">{item.df}</td>
                      <td className="px-3 py-2 text-[var(--accent-teal-ink)]">
                        {item.idf.toFixed(4)}
                      </td>
                      <td className="px-3 py-2 text-[var(--ink-secondary)]">
                        {item.postings_preview
                          .map((p) => `${p.doc_id}(${p.tf})`)
                          .join(", ")}
                        {item.df > 5 ? ", ..." : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {termsPage && termsPage.total_terms > 30 && (
            <div className="mt-3 flex items-center justify-between text-xs text-[var(--ink-secondary)]">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 30))}
                className="ux-press min-h-[32px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums">
                {offset + 1} - {Math.min(offset + 30, termsPage.total_terms)} of{" "}
                {termsPage.total_terms}
              </span>
              <button
                type="button"
                disabled={offset + 30 >= termsPage.total_terms}
                onClick={() => setOffset((o) => o + 30)}
                className="ux-press min-h-[32px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 font-medium text-[var(--ink-primary)] hover:border-[var(--border-strong)] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md lg:col-span-5">
          <h2 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
            Postings List Inspector
          </h2>
          {!selectedTerm ? (
            <p className="mt-2 text-xs text-[var(--ink-secondary)]">
              Click any term in the dictionary table to inspect its sorted postings (doc_id, tf, TF-IDF, fuzzy weight).
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-[var(--ink-primary)]">
                  {selectedTerm.term}
                </span>
                <span className="text-[var(--ink-secondary)]">
                  df = {selectedTerm.df} · idf = {selectedTerm.idf.toFixed(4)}
                </span>
              </div>
              <div className="max-h-[420px] overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                    <tr>
                      <th className="px-3 py-2 font-medium">Doc ID</th>
                      <th className="px-3 py-2 font-medium">tf</th>
                      <th className="px-3 py-2 font-medium">TF-IDF</th>
                      <th className="px-3 py-2 font-medium">Fuzzy w</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                    {selectedTerm.postings.map((p) => (
                      <tr key={p.doc_id} className="hover:bg-[var(--bg-surface)]/80">
                        <td className="px-3 py-1.5 font-semibold text-[var(--ink-primary)]">
                          {p.doc_id}
                        </td>
                        <td className="px-3 py-1.5 text-[var(--ink-secondary)]">{p.tf}</td>
                        <td className="px-3 py-1.5 text-[var(--accent-teal-ink)]">
                          {p.tfidf.toFixed(4)}
                        </td>
                        <td className="px-3 py-1.5 text-[var(--accent-amber)]">
                          {p.fuzzy_weight.toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

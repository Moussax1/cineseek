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
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-base font-semibold text-[#181715]">
              Ch. 2 Visual 5-Step Indexing Pipeline
            </h2>
            <p className="text-xs text-[#625D55]">
              Active settings: Stopwords {config.use_stopwords ? "On" : "Off"} · Normalization: {config.normalization}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void runTrace()}
            className="ux-press min-h-[36px] rounded-lg bg-[#C84B31] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#AD3D25]"
          >
            Trace Text
          </button>
        </div>

        <textarea
          rows={2}
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          aria-label="Sample English text to trace"
          className="mt-3 w-full rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-2.5 text-sm text-[#181715] focus:border-[#C84B31] focus:bg-white focus:outline-none"
        />

        {traceError && (
          <p className="mt-2 text-xs text-[#8F2E1A]">{traceError}</p>
        )}

        {trace && (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {/* Step 1: Lexical */}
            <div className="ux-enter relative rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3" style={{ animationDelay: "0ms" }}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#625D55]">
                  01 · LEXICAL
                </span>
                <ChevronRight className="hidden h-3.5 w-3.5 text-[#CFC7B8] xl:block" aria-hidden="true" />
              </div>
              <p className="mt-1.5 rounded border border-[#E6E1D6] bg-white p-2 font-mono text-[11px] leading-relaxed break-words text-[#181715]">
                {trace.lowercased}
              </p>
            </div>

            {/* Step 2: Tokenization */}
            <div className="ux-enter relative rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3" style={{ animationDelay: "40ms" }}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#625D55]">
                  02 · TOKENS ({trace.raw_tokens.length})
                </span>
                <ChevronRight className="hidden h-3.5 w-3.5 text-[#CFC7B8] xl:block" aria-hidden="true" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.raw_tokens.map((t, i) => (
                  <span
                    key={i}
                    className="rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 text-[#181715]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>

            {/* Step 3: Stopwords */}
            <div className="ux-enter relative rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3" style={{ animationDelay: "80ms" }}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#625D55]">
                  03 · STOPWORDS (-{trace.removed_stopwords.length})
                </span>
                <ChevronRight className="hidden h-3.5 w-3.5 text-[#CFC7B8] xl:block" aria-hidden="true" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.removed_stopwords.length === 0 ? (
                  <span className="text-[#625D55]">None removed</span>
                ) : (
                  trace.removed_stopwords.map((t, i) => (
                    <span
                      key={i}
                      className="rounded border border-[#C84B31]/25 bg-[#FDF0ED] px-1.5 py-0.5 text-[#8F2E1A] line-through"
                    >
                      {t}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Step 4: Normalization */}
            <div className="ux-enter relative rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3" style={{ animationDelay: "120ms" }}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#625D55]">
                  04 · {trace.config.normalization.toUpperCase()}
                </span>
                <ChevronRight className="hidden h-3.5 w-3.5 text-[#CFC7B8] xl:block" aria-hidden="true" />
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                {trace.normalized.map((t, i) => {
                  const orig = trace.after_stopwords[i];
                  const changed = orig !== undefined && orig !== t;
                  return (
                    <span
                      key={i}
                      title={changed ? `${orig} -> ${t}` : t}
                      className={`rounded border px-1.5 py-0.5 ${
                        changed
                          ? "border-[#1F6E6C]/35 bg-[#EFF7F6] font-semibold text-[#144D4B]"
                          : "border-[#E6E1D6] bg-white text-[#181715]"
                      }`}
                    >
                      {t}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Step 5: TF Map */}
            <div className="ux-enter rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] p-3" style={{ animationDelay: "160ms" }}>
              <div className="font-mono text-[11px] font-semibold text-[#625D55]">
                05 · WEIGHTING (tf)
              </div>
              <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px] tabular-nums">
                {Object.entries(trace.tf_map).map(([term, tf]) => (
                  <span
                    key={term}
                    className="rounded border border-[#E6E1D6] bg-white px-1.5 py-0.5 text-[#181715]"
                  >
                    {term}: <strong className="text-[#1F6E6C]">{tf}</strong>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {matrix && (
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#181715]">
                Document-Term Matrix (Small Corpus: |C| = {matrix.doc_ids.length} &lt;= 25)
              </h2>
              <p className="text-xs text-[#625D55]">
                Ch. 2 Slide 50: Presence (0/1), Frequency (tf), and TF-IDF Weight matrices
              </p>
            </div>
            <div className="flex rounded-lg border border-[#E6E1D6] bg-[#F6F4EF] p-0.5 text-xs">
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
                  className={`ux-press min-h-[30px] rounded-md px-2.5 py-1 font-semibold ${
                    matrixMode === m.id
                      ? "bg-white text-[#181715] shadow-2xs"
                      : "text-[#625D55] hover:text-[#181715]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 overflow-x-auto rounded-lg border border-[#E6E1D6]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-[#FAF8F4] font-mono text-[#625D55]">
                <tr>
                  <th className="px-3 py-2">Doc</th>
                  {matrix.terms.map((t) => (
                    <th key={t} className="px-3 py-2">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE2] font-mono">
                {matrix.doc_ids.map((docId, rIdx) => (
                  <tr key={docId}>
                    <td className="px-3 py-2 font-semibold text-[#181715]">{docId}</td>
                    {matrix[matrixMode][rIdx].map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className={`px-3 py-2 ${
                          val > 0 ? "font-semibold text-[#1F6E6C]" : "text-[#A8A196]"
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
        <div className="rounded-xl border border-[#E6E1D6] bg-white p-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-base font-semibold text-[#181715]">
                Inverted Index Dictionary
              </h2>
              <p className="text-xs text-[#625D55] tabular-nums">
                {termsPage ? `${termsPage.total_terms.toLocaleString()} matching terms` : "Loading..."}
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
              className="min-h-[36px] rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-1 text-xs text-[#181715] focus:border-[#1F6E6C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="mt-3 overflow-x-auto rounded-lg border border-[#E6E1D6]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="bg-[#FAF8F4] text-[#625D55]">
                <tr>
                  <th className="px-3 py-2 font-medium">Term</th>
                  <th className="px-3 py-2 font-medium">df</th>
                  <th className="px-3 py-2 font-medium">idf = log10(|C|/df)</th>
                  <th className="px-3 py-2 font-medium">Postings Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE2] font-mono">
                {termsPage?.items.map((item) => {
                  const active = selectedTerm?.term === item.term;
                  return (
                    <tr
                      key={item.term}
                      onClick={() => void api.getTermDetail(item.term).then(setSelectedTerm)}
                      className={`cursor-pointer transition-colors hover:bg-[#FAF8F4] ${
                        active ? "bg-[#EFF7F6]" : ""
                      }`}
                    >
                      <td className="px-3 py-2 font-semibold text-[#181715]">{item.term}</td>
                      <td className="px-3 py-2">{item.df}</td>
                      <td className="px-3 py-2 text-[#1F6E6C]">{item.idf.toFixed(4)}</td>
                      <td className="px-3 py-2 text-[#625D55]">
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
            <div className="mt-3 flex items-center justify-between text-xs text-[#625D55]">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 30))}
                className="ux-press min-h-[32px] rounded-md border border-[#E6E1D6] bg-white px-3 py-1 font-medium text-[#181715] disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-mono tabular-nums">
                {offset + 1} - {Math.min(offset + 30, termsPage.total_terms)} of {termsPage.total_terms}
              </span>
              <button
                type="button"
                disabled={offset + 30 >= termsPage.total_terms}
                onClick={() => setOffset((o) => o + 30)}
                className="ux-press min-h-[32px] rounded-md border border-[#E6E1D6] bg-white px-3 py-1 font-medium text-[#181715] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#E6E1D6] bg-white p-4 lg:col-span-5">
          <h2 className="font-editorial text-base font-semibold text-[#181715]">
            Postings List Inspector
          </h2>
          {!selectedTerm ? (
            <p className="mt-2 text-xs text-[#625D55]">
              Click any term in the dictionary table to inspect its sorted postings (doc_id, tf, TF-IDF, fuzzy weight).
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-2 font-mono text-xs tabular-nums">
                <span className="font-semibold text-[#181715]">{selectedTerm.term}</span>
                <span className="text-[#625D55]">
                  df = {selectedTerm.df} · idf = {selectedTerm.idf.toFixed(4)}
                </span>
              </div>
              <div className="max-h-96 overflow-auto rounded-lg border border-[#E6E1D6]">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-[#FAF8F4] text-[#625D55]">
                    <tr>
                      <th className="px-3 py-2">Doc ID</th>
                      <th className="px-3 py-2">tf</th>
                      <th className="px-3 py-2">TF-IDF</th>
                      <th className="px-3 py-2">Fuzzy w</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0ECE2] font-mono">
                    {selectedTerm.postings.map((p) => (
                      <tr key={p.doc_id}>
                        <td className="px-3 py-1.5 font-semibold text-[#181715]">{p.doc_id}</td>
                        <td className="px-3 py-1.5">{p.tf}</td>
                        <td className="px-3 py-1.5 text-[#1F6E6C]">{p.tfidf.toFixed(4)}</td>
                        <td className="px-3 py-1.5 text-[#8C580D]">{p.fuzzy_weight.toFixed(4)}</td>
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

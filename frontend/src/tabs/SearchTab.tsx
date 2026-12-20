import React, { useEffect, useRef, useState } from "react";
import { Filter, Search, X } from "lucide-react";
import { api } from "../api/client";
import type {
  DemoQueryItem,
  DocumentDetailResponse,
  ExplainResponse,
  FacetsResponse,
  ImplicitOp,
  ModelSearchResult,
  RetrievalModel,
} from "../types/ir";
import { CosineAnglePlot } from "../components/CosineAnglePlot";
import { ExplainDrawer } from "../components/ExplainDrawer";
import { ResultCard } from "../components/ResultCard";

interface SearchTabProps {
  activeCorpusId: string;
  docCount: number;
  facets: FacetsResponse;
}

const MODEL_META: Record<
  RetrievalModel,
  { title: string; subtitle: string; badgeClass: string; accentBorder: string }
> = {
  vsm: {
    title: "Vector Space Model (TF-IDF + Cosine)",
    subtitle: "Approximate matching, ranked descending",
    badgeClass: "border-[#1F6E6C]/30 bg-[#EFF7F6] text-[#144D4B]",
    accentBorder: "border-t-2 border-t-[#1F6E6C]",
  },
  fuzzy: {
    title: "Fuzzy Logic Boolean",
    subtitle: "min / max / 1 - w over normalized weights, ranked",
    badgeClass: "border-[#B9781A]/35 bg-[#FEF6E8] text-[#7C4A03]",
    accentBorder: "border-t-2 border-t-[#B9781A]",
  },
  boolean: {
    title: "Strict Boolean",
    subtitle: "Unranked: Match Order (Doc ID), exact RSV in {0, 1}",
    badgeClass: "border-[#C84B31]/30 bg-[#FDF0ED] text-[#8F2E1A]",
    accentBorder: "border-t-2 border-t-[#C84B31]",
  },
};

export const SearchTab: React.FC<SearchTabProps> = ({
  activeCorpusId,
  docCount,
  facets,
}) => {
  const [query, setQuery] = useState("time travel AND paradox");
  const [modelMode, setModelMode] = useState<RetrievalModel | "all">("all");
  const [implicitOp, setImplicitOp] = useState<ImplicitOp>("AND");
  const [yearMin, setYearMin] = useState<string>("");
  const [yearMax, setYearMax] = useState<string>("");
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  const [demoQueries, setDemoQueries] = useState<DemoQueryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [astRepr, setAstRepr] = useState<string>("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [results, setResults] = useState<Record<string, ModelSearchResult> | null>(null);

  const [explainOpen, setExplainOpen] = useState(false);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explainData, setExplainData] = useState<ExplainResponse | null>(null);
  const [explainTitle, setExplainTitle] = useState("");

  const [docDetail, setDocDetail] = useState<DocumentDetailResponse | null>(null);
  const didAutoRunRef = useRef(false);

  useEffect(() => {
    api
      .getDemoQueries()
      .then(setDemoQueries)
      .catch(() => setDemoQueries([]));
  }, []);

  useEffect(() => {
    setSelectedGenres([]);
    setYearMin("");
    setYearMax("");
    setShowFilters(false);
    setResults(null);
    setError(null);
    if (activeCorpusId === "td_revision") {
      setQuery("store OR huge");
    } else if (activeCorpusId === "cranfield") {
      setQuery("wing supersonic boundary layer");
    } else if (activeCorpusId === "cineseek") {
      setQuery("time travel AND paradox");
    }
  }, [activeCorpusId]);

  useEffect(() => {
    if (!didAutoRunRef.current && activeCorpusId === "cineseek" && docCount > 0) {
      didAutoRunRef.current = true;
      void executeSearch("time travel AND paradox");
    }
  }, [activeCorpusId, docCount]);

  useEffect(() => {
    if (!docDetail) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDocDetail(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [docDetail]);

  const executeSearch = async (
    overrideQuery?: string,
    overrideImplicitOp?: ImplicitOp
  ) => {
    const qText = (overrideQuery ?? query).trim();
    const activeImplicitOp = overrideImplicitOp ?? implicitOp;
    if (!qText) {
      setError("Enter a search query first (e.g., robot stranded planet).");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const filters =
        yearMin || yearMax || selectedGenres.length > 0
          ? {
              year_min: yearMin ? Number(yearMin) : null,
              year_max: yearMax ? Number(yearMax) : null,
              genres: selectedGenres,
            }
          : undefined;
      const res = await api.search({
        query: qText,
        model: modelMode,
        implicit_op: activeImplicitOp,
        filters,
        top_k: 25,
      });
      setAstRepr(res.ast_repr);
      setWarnings(res.warnings);
      setResults(res.results_by_model);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
      setResults(null);
    } finally {
      setLoading(false);
    }
  };

  const handleExplain = async (docId: string, model: RetrievalModel, title: string) => {
    setExplainOpen(true);
    setExplainTitle(title);
    setExplainLoading(true);
    setExplainError(null);
    try {
      const exp = await api.explain({
        query,
        doc_id: docId,
        model,
        implicit_op: implicitOp,
      });
      setExplainData(exp);
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : "Failed to explain score.");
    } finally {
      setExplainLoading(false);
    }
  };

  const handleInspectDoc = async (docId: string) => {
    try {
      const detail = await api.getDocument(docId);
      setDocDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document.");
    }
  };

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const visibleModels: RetrievalModel[] =
    modelMode === "all" ? ["vsm", "fuzzy", "boolean"] : [modelMode];

  const vsmHits = results?.vsm?.hits ?? [];
  const activeFilterCount =
    (yearMin ? 1 : 0) + (yearMax ? 1 : 0) + selectedGenres.length;
  const queryTermCount = (query.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (t) => t !== "and" && t !== "or" && t !== "not"
  ).length;

  return (
    <div className="space-y-5">
      {/* Hero Search Stage */}
      <section className="rounded-2xl border border-[#E6E1D6] bg-white p-4 shadow-sm sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeSearch();
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="flex min-h-[48px] flex-1 items-center gap-2 rounded-xl border border-[#D8D1C3] bg-[#FAF8F4] px-3 focus-within:border-[#C84B31] focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0 text-[#625D55]" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search plots with keywords or Boolean syntax (AND, OR, NOT, parentheses)..."
              aria-label="Search query"
              className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#181715] placeholder:text-[#7A746B] focus:outline-none"
            />
            <div
              className="hidden items-center gap-1 rounded-md border border-[#E6E1D6] bg-white p-0.5 sm:flex"
              role="group"
              aria-label="Implicit Boolean operator"
            >
              <span className="px-1.5 text-[11px] font-medium text-[#625D55]">
                Implicit:
              </span>
              {(["AND", "OR"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setImplicitOp(op)}
                  className={`min-h-[26px] rounded px-2 font-mono text-[11px] font-semibold ${
                    implicitOp === op
                      ? "bg-[#181715] text-white"
                      : "text-[#625D55] hover:text-[#181715]"
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="ux-press min-h-[48px] rounded-xl bg-[#C84B31] px-6 py-2 text-sm font-semibold text-white hover:bg-[#AD3D25] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] disabled:opacity-60"
          >
            {loading ? "Searching..." : "Search Archive"}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[#625D55]">View:</span>
            {(["all", "vsm", "fuzzy", "boolean"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModelMode(m)}
                className={`ux-press min-h-[32px] rounded-md border px-2.5 py-1 text-xs font-semibold ${
                  modelMode === m
                    ? "border-[#181715] bg-[#181715] text-white"
                    : "border-[#E6E1D6] bg-white text-[#625D55] hover:text-[#181715]"
                }`}
              >
                {m === "all"
                  ? "Compare All 3"
                  : m === "vsm"
                  ? "VSM"
                  : m === "fuzzy"
                  ? "Fuzzy Boolean"
                  : "Strict Boolean"}
              </button>
            ))}

            <div className="ml-1 flex items-center gap-1 rounded-md border border-[#E6E1D6] bg-[#FAF8F4] p-0.5 sm:hidden">
              {(["AND", "OR"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setImplicitOp(op)}
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    implicitOp === op ? "bg-[#181715] text-white" : "text-[#625D55]"
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          {facets.genres.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              className="ux-press inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-1 text-xs font-semibold text-[#181715] hover:border-[#CFC7B8]"
            >
              <Filter className="h-3.5 w-3.5 text-[#625D55]" aria-hidden="true" />
              Filters (Year · Genre)
              {activeFilterCount > 0 && (
                <span
                  key={activeFilterCount}
                  className="ux-pop rounded-full bg-[#C84B31] px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums"
                >
                  {activeFilterCount}
                </span>
              )}
            </button>
          )}
        </div>

        {activeCorpusId === "cineseek" && demoQueries.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#F0ECE2] pt-3">
            <span className="text-xs font-medium text-[#625D55]">Archive presets:</span>
            {demoQueries.map((dq) => (
              <button
                key={dq.query}
                type="button"
                onClick={() => {
                  setQuery(dq.query);
                  void executeSearch(dq.query);
                }}
                className="ux-press min-h-[30px] rounded-full border border-[#E6E1D6] bg-[#FAF8F4] px-3 py-1 text-xs font-medium text-[#181715] hover:border-[#C84B31]/50 hover:bg-[#FDF0ED]"
              >
                {dq.label}
              </button>
            ))}
          </div>
        )}

        {showFilters && facets.genres.length > 0 && (
          <div className="ux-banner mt-3 origin-top space-y-3 rounded-xl border border-[#E6E1D6] bg-[#FAF8F4] p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-[#625D55]">
                Year min ({facets.year_min ?? ""}):
                <input
                  type="number"
                  value={yearMin}
                  onChange={(e) => setYearMin(e.target.value)}
                  placeholder={String(facets.year_min ?? "")}
                  className="ml-1.5 w-20 rounded-md border border-[#E6E1D6] bg-white px-2 py-1 font-mono text-xs text-[#181715]"
                />
              </label>
              <label className="text-xs font-medium text-[#625D55]">
                Year max ({facets.year_max ?? ""}):
                <input
                  type="number"
                  value={yearMax}
                  onChange={(e) => setYearMax(e.target.value)}
                  placeholder={String(facets.year_max ?? "")}
                  className="ml-1.5 w-20 rounded-md border border-[#E6E1D6] bg-white px-2 py-1 font-mono text-xs text-[#181715]"
                />
              </label>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setYearMin("");
                    setYearMax("");
                    setSelectedGenres([]);
                  }}
                  className="text-xs font-semibold text-[#C84B31] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {facets.genres.slice(0, 24).map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => toggleGenre(genre)}
                    className={`ux-press rounded-md border px-2 py-1 text-xs font-medium ${
                      active
                        ? "border-[#C84B31] bg-[#C84B31] text-white"
                        : "border-[#E6E1D6] bg-white text-[#625D55] hover:text-[#181715]"
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[#C84B31]/35 bg-[#FDF0ED] p-4 text-sm text-[#8F2E1A]">
          {error}
        </div>
      )}

      {loading && !results && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3" aria-busy="true" aria-label="Loading search results">
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-3">
              <div className="h-16 animate-pulse rounded-xl border border-[#E6E1D6] bg-white" />
              <div className="h-36 animate-pulse rounded-xl border border-[#E6E1D6] bg-white" />
              <div className="h-36 animate-pulse rounded-xl border border-[#E6E1D6] bg-white" />
            </div>
          ))}
        </div>
      )}

      {!results && !error && !loading && (
        <div className="rounded-xl border border-dashed border-[#D8D1C3] bg-white p-10 text-center">
          <p className="font-editorial text-lg font-semibold text-[#181715]">
            Ready to query the archive
          </p>
          <p className="mt-1 text-xs text-[#625D55]">
            Run a search or choose a curated preset above to inspect Strict Boolean, VSM Cosine, and Fuzzy Boolean side by side.
          </p>
        </div>
      )}

      {results && (
        <div className="space-y-5">
          {(astRepr || warnings.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E1D6] bg-white px-4 py-2.5 text-xs">
              <div className="font-mono text-[#181715]">
                <span className="font-semibold text-[#625D55]">Parsed AST: </span>
                {astRepr}
              </div>
              {warnings.length > 0 && (
                <div className="rounded bg-[#FEF6E8] px-2 py-0.5 text-[#7C4A03]">
                  {warnings.join(" | ")}
                </div>
              )}
            </div>
          )}

          {vsmHits.length > 0 && (
            <CosineAnglePlot
              hits={vsmHits}
              onExplainDoc={(docId) => {
                const hit = vsmHits.find((h) => h.doc_id === docId);
                void handleExplain(docId, "vsm", hit?.title ?? docId);
              }}
            />
          )}

          <div
            className={`grid grid-cols-1 gap-4 ${
              visibleModels.length === 3
                ? "lg:grid-cols-3"
                : visibleModels.length === 2
                ? "lg:grid-cols-2"
                : ""
            }`}
          >
            {visibleModels.map((m) => {
              const res = results[m];
              const meta = MODEL_META[m];
              if (!res) return null;
              return (
                <section key={m} className="space-y-3">
                  <div
                    className={`rounded-xl border border-[#E6E1D6] bg-white p-3.5 ${meta.accentBorder}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[#181715]">
                        {meta.title}
                      </h2>
                      <span
                        className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${meta.badgeClass}`}
                      >
                        {res.total_hits} hits
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#625D55]">{meta.subtitle}</p>
                  </div>

                  {res.hits.length === 0 ? (
                    <div className="space-y-3 rounded-xl border border-[#E6E1D6] bg-white p-4 text-xs text-[#625D55]">
                      <p>No matching documents for this model and current filters.</p>
                      {(m === "boolean" || m === "fuzzy") &&
                        implicitOp === "AND" &&
                        queryTermCount >= 3 && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setImplicitOp("OR");
                              void executeSearch(undefined, "OR");
                            }}
                            className="ux-press inline-flex min-h-[44px] items-center rounded-lg border border-[#D8D1C3] bg-[#FAF8F4] px-3 py-1.5 text-left text-xs font-semibold text-[#181715] hover:border-[#C84B31]/60 hover:bg-[#F6F4EF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C84B31] disabled:opacity-60 sm:min-h-[34px]"
                          >
                            0 exact AND matches: Retry with Implicit OR
                          </button>
                        )}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {res.hits.map((hit, idx) => (
                        <ResultCard
                          key={`${m}-${hit.doc_id}`}
                          hit={hit}
                          rank={idx + 1}
                          model={m}
                          ranked={res.ranked}
                          onExplain={(id, mdl, title) => void handleExplain(id, mdl, title)}
                          onInspectDoc={(id) => void handleInspectDoc(id)}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      <ExplainDrawer
        open={explainOpen}
        loading={explainLoading}
        error={explainError}
        data={explainData}
        docTitle={explainTitle}
        onClose={() => setExplainOpen(false)}
      />

      {docDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-[#181715]/40"
            onClick={() => setDocDetail(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Document Inspector"
            className="ux-enter relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col rounded-xl border border-[#E6E1D6] bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-[#E6E1D6] bg-[#FAF8F4] px-5 py-4">
              <div>
                <div className="font-mono text-xs text-[#625D55] tabular-nums">
                  {docDetail.doc_id} {docDetail.year ? `(${docDetail.year})` : ""} · ||D||2 = {docDetail.doc_norm.toFixed(4)}
                </div>
                <h2 className="font-editorial mt-0.5 text-lg font-semibold text-[#181715]">
                  {docDetail.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDocDetail(null)}
                aria-label="Close document inspector"
                className="ux-press flex h-10 w-10 items-center justify-center rounded-lg border border-[#E6E1D6] bg-white text-[#181715] hover:bg-[#F6F4EF]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-auto p-5">
              <p className="text-sm leading-relaxed text-[#181715]">{docDetail.text}</p>
              <div>
                <h3 className="mb-2 text-xs font-semibold text-[#625D55] uppercase">
                  Indexed Terms (Top TF-IDF Weights)
                </h3>
                <div className="max-h-60 overflow-auto rounded-lg border border-[#E6E1D6]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 bg-[#FAF8F4] text-[#625D55]">
                      <tr>
                        <th className="px-3 py-2">Term</th>
                        <th className="px-3 py-2">tf</th>
                        <th className="px-3 py-2">idf</th>
                        <th className="px-3 py-2">TF-IDF</th>
                        <th className="px-3 py-2">Fuzzy w</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE2] font-mono">
                      {docDetail.terms.slice(0, 40).map((t) => (
                        <tr key={t.term}>
                          <td className="px-3 py-1.5 font-semibold text-[#181715]">{t.term}</td>
                          <td className="px-3 py-1.5">{t.tf}</td>
                          <td className="px-3 py-1.5">{t.idf.toFixed(4)}</td>
                          <td className="px-3 py-1.5 text-[#1F6E6C]">{t.tfidf.toFixed(4)}</td>
                          <td className="px-3 py-1.5 text-[#8C580D]">{t.fuzzy_weight.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

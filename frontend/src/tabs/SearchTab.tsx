import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Filter, Search, X } from "lucide-react";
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
    title: "Vector Space Model",
    subtitle: "TF-IDF + Cosine similarity, ranked descending",
    badgeClass:
      "border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]",
    accentBorder: "border-t-2 border-t-[var(--accent-teal)]",
  },
  fuzzy: {
    title: "Fuzzy Logic Boolean",
    subtitle: "min / max / 1 - w over normalized weights, ranked",
    badgeClass:
      "border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] text-[var(--accent-amber)]",
    accentBorder: "border-t-2 border-t-[var(--accent-amber)]",
  },
  boolean: {
    title: "Strict Boolean",
    subtitle: "Unranked match order (Doc ID), exact RSV in {0, 1}",
    badgeClass:
      "border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] text-[var(--accent-ember-ink)]",
    accentBorder: "border-t-2 border-t-[var(--accent-ember)]",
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
  const [astExpanded, setAstExpanded] = useState(false);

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
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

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
    setAstExpanded(false);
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
    if (!showFilters) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setShowFilters(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowFilters(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showFilters]);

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
      {/* Centered Glass Spotlight Search */}
      <section className="mx-auto max-w-4xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-glass)] p-4 shadow-[var(--shadow-card)] backdrop-blur-xl sm:p-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeSearch();
          }}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="flex min-h-[48px] flex-1 items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 transition-colors focus-within:border-[var(--accent-ember)]">
            <Search className="h-4 w-4 shrink-0 text-[var(--ink-secondary)]" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search plots or Boolean syntax (AND, OR, NOT, parentheses)..."
              aria-label="Search query"
              className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/70 focus:outline-none"
            />
            <div
              className="hidden items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5 sm:flex"
              role="group"
              aria-label="Implicit Boolean operator"
            >
              {(["AND", "OR"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setImplicitOp(op)}
                  className={`min-h-[24px] rounded-full px-2.5 font-mono text-[10.5px] font-bold transition-colors ${
                    implicitOp === op
                      ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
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
            className="ux-press min-h-[48px] shrink-0 rounded-xl bg-[var(--accent-ember)] px-6 py-2 text-sm font-semibold text-[var(--ink-on-ember)] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] disabled:opacity-60"
          >
            {loading ? "Searching..." : "Search"}
          </button>
        </form>

        {/* Controls row: compact model-view segmented control + Filters popover */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
              role="group"
              aria-label="Retrieval model view"
            >
              {(["all", "vsm", "fuzzy", "boolean"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModelMode(m)}
                  className={`ux-press rounded-full px-3 py-1 text-xs font-semibold ${
                    modelMode === m
                      ? "bg-[var(--accent-ember)] text-[var(--ink-on-ember)]"
                      : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {m === "all"
                    ? "Compare All"
                    : m === "vsm"
                    ? "VSM"
                    : m === "fuzzy"
                    ? "Fuzzy"
                    : "Boolean"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5 sm:hidden">
              {(["AND", "OR"] as const).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setImplicitOp(op)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10.5px] font-bold ${
                    implicitOp === op
                      ? "bg-[var(--ink-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--ink-secondary)]"
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>
          </div>

          {facets.genres.length > 0 && (
            <div ref={filterPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-haspopup="dialog"
                className="ux-press inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              >
                <Filter className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span
                    key={activeFilterCount}
                    className="ux-pop rounded-full bg-[var(--accent-ember)] px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-[var(--ink-on-ember)] tabular-nums"
                  >
                    {activeFilterCount}
                  </span>
                )}
              </button>

              {showFilters && (
                <div
                  role="dialog"
                  aria-label="Search filters"
                  className="ux-enter fixed inset-x-4 top-28 z-40 space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-popover)] p-4 shadow-[var(--shadow-popover)] backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                      Filter by Year and Genre
                    </span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setYearMin("");
                          setYearMax("");
                          setSelectedGenres([]);
                        }}
                        className="text-xs font-semibold text-[var(--accent-ember-ink)] hover:underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                      Year min ({facets.year_min ?? ""})
                      <input
                        type="number"
                        value={yearMin}
                        onChange={(e) => setYearMin(e.target.value)}
                        placeholder={String(facets.year_min ?? "")}
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-ember)] focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--ink-secondary)]">
                      Year max ({facets.year_max ?? ""})
                      <input
                        type="number"
                        value={yearMax}
                        onChange={(e) => setYearMax(e.target.value)}
                        placeholder={String(facets.year_max ?? "")}
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-mono text-xs text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-ember)] focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto pt-1">
                    {facets.genres.slice(0, 24).map((genre) => {
                      const active = selectedGenres.includes(genre);
                      return (
                        <button
                          key={genre}
                          type="button"
                          onClick={() => toggleGenre(genre)}
                          className={`ux-press rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            active
                              ? "border-[var(--accent-ember)] bg-[var(--accent-ember)] text-[var(--ink-on-ember)]"
                              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                          }`}
                        >
                          {genre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Preset chips */}
        {activeCorpusId === "cineseek" && demoQueries.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-hairline)] pt-3">
            <span className="shrink-0 text-[11px] font-medium text-[var(--ink-secondary)]">
              Presets:
            </span>
            {demoQueries.map((dq) => (
              <button
                key={dq.query}
                type="button"
                onClick={() => {
                  setQuery(dq.query);
                  void executeSearch(dq.query);
                }}
                className="ux-press shrink-0 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent-ember-border)] hover:bg-[var(--accent-ember-soft)] hover:text-[var(--accent-ember-ink)]"
              >
                {dq.label}
              </button>
            ))}
          </div>
        )}

        {/* Collapsible 1-line AST & pruned-stopword pill */}
        {results && (astRepr || warnings.length > 0) && (
          <div className="mt-3 border-t border-[var(--border-hairline)] pt-2.5">
            <button
              type="button"
              onClick={() => setAstExpanded((open) => !open)}
              aria-expanded={astExpanded}
              className="ux-press flex w-full items-center justify-between gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-left text-xs hover:border-[var(--border-strong)]"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 font-mono text-[10.5px] font-semibold text-[var(--ink-secondary)] uppercase">
                  AST
                </span>
                <span className="truncate font-mono text-[11px] text-[var(--ink-primary)]">
                  {astRepr}
                </span>
                {warnings.length > 0 && (
                  <span className="shrink-0 rounded-full border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-amber)] tabular-nums">
                    {warnings.length} notice{warnings.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-secondary)] transition-transform duration-150 ${
                  astExpanded ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {astExpanded && (
              <div className="ux-banner mt-2 space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 text-xs">
                <div>
                  <div className="text-[10.5px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                    Parsed AST
                  </div>
                  <div className="mt-1 break-words font-mono text-[11px] text-[var(--ink-primary)]">
                    {astRepr}
                  </div>
                </div>
                {warnings.length > 0 && (
                  <div className="rounded-lg border border-[var(--accent-amber)]/35 bg-[var(--accent-amber-soft)] px-3 py-2 text-[var(--accent-amber)]">
                    {warnings.join(" | ")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] p-4 text-sm text-[var(--accent-ember-ink)]">
          {error}
        </div>
      )}

      {loading && !results && (
        <div
          className="grid grid-cols-1 gap-4 lg:grid-cols-3"
          aria-busy="true"
          aria-label="Loading search results"
        >
          {[0, 1, 2].map((col) => (
            <div key={col} className="space-y-3">
              <div className="h-16 animate-pulse rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
              <div className="h-36 animate-pulse rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
              <div className="h-36 animate-pulse rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]" />
            </div>
          ))}
        </div>
      )}

      {!results && !error && !loading && (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-10 text-center">
          <p className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
            Ready to query the archive
          </p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            Run a search or choose a preset above to inspect Strict Boolean, VSM Cosine, and Fuzzy Boolean side by side.
          </p>
        </div>
      )}

      {results && (
        <div className="space-y-5">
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
                    className={`rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 ${meta.accentBorder}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
                        {meta.title}
                      </h2>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${meta.badgeClass}`}
                      >
                        {res.total_hits} hits
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">{meta.subtitle}</p>
                  </div>

                  {res.hits.length === 0 ? (
                    <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--ink-secondary)]">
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
                            className="ux-press inline-flex min-h-[44px] items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-left text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-ember-border)] hover:bg-[var(--accent-ember-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] disabled:opacity-60 sm:min-h-[34px]"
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
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setDocDetail(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Document Inspector"
            className="ux-enter relative z-10 flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-popover)] shadow-[var(--shadow-popover)] backdrop-blur-xl"
          >
            <div className="flex items-start justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-4">
              <div>
                <div className="font-mono text-xs text-[var(--ink-secondary)] tabular-nums">
                  {docDetail.doc_id} {docDetail.year ? `(${docDetail.year})` : ""} · ||D||2 ={" "}
                  {docDetail.doc_norm.toFixed(4)}
                </div>
                <h2 className="font-editorial mt-0.5 text-lg font-semibold text-[var(--ink-primary)]">
                  {docDetail.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDocDetail(null)}
                aria-label="Close document inspector"
                className="ux-press flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-auto p-5">
              <p className="text-sm leading-relaxed text-[var(--ink-primary)]">{docDetail.text}</p>
              <div>
                <h3 className="mb-2 text-xs font-semibold text-[var(--ink-secondary)] uppercase">
                  Indexed Terms (Top TF-IDF Weights)
                </h3>
                <div className="max-h-60 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)]">
                      <tr>
                        <th className="px-3 py-2">Term</th>
                        <th className="px-3 py-2">tf</th>
                        <th className="px-3 py-2">idf</th>
                        <th className="px-3 py-2">TF-IDF</th>
                        <th className="px-3 py-2">Fuzzy w</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                      {docDetail.terms.slice(0, 40).map((t) => (
                        <tr key={t.term}>
                          <td className="px-3 py-1.5 font-semibold text-[var(--ink-primary)]">
                            {t.term}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--ink-secondary)]">{t.tf}</td>
                          <td className="px-3 py-1.5 text-[var(--ink-secondary)]">
                            {t.idf.toFixed(4)}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--accent-teal-ink)]">
                            {t.tfidf.toFixed(4)}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--accent-amber)]">
                            {t.fuzzy_weight.toFixed(4)}
                          </td>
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

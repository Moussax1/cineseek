import React, { useEffect, useState } from "react";
import { Check, Download, X } from "lucide-react";
import { api } from "../api/client";
import type {
  BatchSeries,
  EvalQueryItem,
  ImplicitOp,
  IndexConfig,
  RetrievalModel,
  SingleEvalAPIResponse,
} from "../types/ir";
import { PRChart } from "../components/PRChart";

interface EvaluateTabProps {
  activeCorpusId: string;
  config: IndexConfig;
}

type EvalMode = "live_judge" | "cranfield_single" | "cranfield_batch";

export const EvaluateTab: React.FC<EvaluateTabProps> = ({
  activeCorpusId,
  config,
}) => {
  const [evalMode, setEvalMode] = useState<EvalMode>(
    activeCorpusId === "cranfield" ? "cranfield_single" : "live_judge"
  );
  const [model, setModel] = useState<RetrievalModel>("vsm");
  const [implicitOp, setImplicitOp] = useState<ImplicitOp>("OR");

  const [liveQuery, setLiveQuery] = useState("robot stranded planet");
  const [judgedRelevant, setJudgedRelevant] = useState<string[]>([]);
  const [totalRelOverride, setTotalRelOverride] = useState<string>("");

  const [cranQueries, setCranQueries] = useState<EvalQueryItem[]>([]);
  const [selectedQueryId, setSelectedQueryId] = useState<string>("1");

  const [batchKind, setBatchKind] = useState<"models" | "normalizers">("models");
  const [batchModel, setBatchModel] = useState<"vsm" | "fuzzy">("vsm");
  const [queryLimit, setQueryLimit] = useState<string>("50");

  const [singleResult, setSingleResult] = useState<SingleEvalAPIResponse | null>(null);
  const [batchSeries, setBatchSeries] = useState<BatchSeries[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api
      .listEvalQueries()
      .then((qs) => {
        setCranQueries(qs);
        if (qs.length > 0) setSelectedQueryId(qs[0].query_id);
      })
      .catch(() => setCranQueries([]));
  }, []);

  const runLiveJudge = async (nextRelevant?: string[], overrideVal?: string) => {
    const q = liveQuery.trim();
    if (!q) {
      setError("Enter a query to evaluate.");
      return;
    }
    const relList = nextRelevant ?? judgedRelevant;
    const rawOv = overrideVal ?? totalRelOverride;
    const parsedOv = rawOv.trim() !== "" ? Number(rawOv) : undefined;

    setLoading(true);
    setError(null);
    try {
      const res = await api.evalSingle({
        query_text: q,
        model,
        implicit_op: "AND",
        top_k: 15,
        relevant_doc_ids: relList,
        total_relevant_override: parsedOv,
      });
      setSingleResult(res);
      setBatchSeries([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evaluation failed.");
    } finally {
      setLoading(false);
    }
  };

  const toggleDocJudgment = (docId: string) => {
    const next = judgedRelevant.includes(docId)
      ? judgedRelevant.filter((id) => id !== docId)
      : [...judgedRelevant, docId];
    setJudgedRelevant(next);
    void runLiveJudge(next);
  };

  const runCranfieldSingle = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.evalSingle({
        query_id: selectedQueryId,
        model,
        implicit_op: implicitOp,
        top_k: 50,
      });
      setSingleResult(res);
      setBatchSeries([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cranfield evaluation failed.");
    } finally {
      setLoading(false);
    }
  };

  const runCranfieldBatch = async () => {
    setLoading(true);
    setError(null);
    try {
      const lim = queryLimit === "all" ? null : Number(queryLimit);
      const res = await api.evalBatch({
        mode: batchKind,
        model: batchModel,
        query_limit: lim,
        top_k: 100,
        implicit_op: implicitOp,
      });
      setBatchSeries(res.series);
      setSingleResult(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Batch evaluation failed.");
    } finally {
      setLoading(false);
    }
  };

  const activeSeriesForChart: BatchSeries[] =
    evalMode === "cranfield_batch"
      ? batchSeries
      : singleResult
      ? [
          {
            label: `${model.toUpperCase()} (11-pt Interpolated)`,
            query_count: 1,
            interpolated_11pt: singleResult.interpolated_11pt,
            mean_ap_11pt: singleResult.avg_precision_11pt,
          },
        ]
      : [];

  const handleExportCsv = () => {
    const singlePayload = singleResult
      ? {
          total_relevant: singleResult.total_relevant,
          retrieved_count: singleResult.retrieved_count,
          relevant_retrieved: singleResult.relevant_retrieved,
          ranks: singleResult.ranks,
          raw_curve: singleResult.raw_curve,
          interpolated_11pt: singleResult.interpolated_11pt,
          avg_precision_11pt: singleResult.avg_precision_11pt,
        }
      : null;

    void api.exportCsv({
      title: "CineSeek Evaluation",
      single: singlePayload,
      series: activeSeriesForChart,
    });
  };

  const handleExportPng = () => {
    void api.exportPng({
      title:
        evalMode === "cranfield_batch"
          ? `Cranfield Mean 11-pt P-R (${batchKind})`
          : `Precision-Recall Curve: ${singleResult?.query_text.slice(0, 48) ?? ""}`,
      series: activeSeriesForChart,
      raw_curve: evalMode !== "cranfield_batch" ? singleResult?.raw_curve : null,
    });
  };

  const finalRank =
    singleResult && singleResult.ranks.length > 0
      ? singleResult.ranks[singleResult.ranks.length - 1]
      : null;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap gap-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
            role="tablist"
            aria-label="Evaluation mode"
          >
            {(
              [
                { id: "live_judge", label: "Live CineSeek Judge" },
                { id: "cranfield_single", label: "Cranfield Single" },
                { id: "cranfield_batch", label: "Cranfield Batch" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={evalMode === tab.id}
                onClick={() => {
                  setEvalMode(tab.id);
                  setError(null);
                }}
                className={`ux-press rounded-full px-3.5 py-1.5 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-ember)] ${
                  evalMode === tab.id
                    ? "bg-[var(--accent-ember)] text-[var(--ink-on-ember)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {(singleResult || batchSeries.length > 0) && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="ux-press inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--ink-secondary)]" aria-hidden="true" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className="ux-press inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--ink-primary)] px-3 text-xs font-semibold text-[var(--bg-canvas)] hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export 300-DPI PNG
              </button>
            </div>
          )}
        </div>

        {evalMode === "live_judge" && (
          <div className="mt-4 space-y-3 border-t border-[var(--border-hairline)] pt-4">
            <p className="text-xs text-[var(--ink-secondary)]">
              Ch. 1 Sec. 4 and Ch. 4: Query the active corpus ({activeCorpusId}), mark each movie Pertinent or Non Pertinent, and watch Precision, Recall, Noise, Silence, and the 11-point interpolated PR curve update live.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={liveQuery}
                onChange={(e) => setLiveQuery(e.target.value)}
                aria-label="Live evaluation query"
                className="min-h-[42px] min-w-[240px] flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
              />
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as RetrievalModel)}
                aria-label="Model for live judge"
                className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
              >
                <option value="vsm">VSM (TF-IDF Cosine)</option>
                <option value="fuzzy">Fuzzy Boolean</option>
                <option value="boolean">Strict Boolean</option>
              </select>
              <input
                type="number"
                min={0}
                value={totalRelOverride}
                onChange={(e) => {
                  setTotalRelOverride(e.target.value);
                  if (singleResult) void runLiveJudge(judgedRelevant, e.target.value);
                }}
                placeholder="Total |P| (optional)"
                aria-label="Total relevant documents override"
                className="min-h-[42px] w-40 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 font-mono text-xs text-[var(--ink-primary)] tabular-nums focus:border-[var(--accent-ember)] focus:outline-none"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setJudgedRelevant([]);
                  void runLiveJudge([]);
                }}
                className="ux-press min-h-[42px] rounded-xl bg-[var(--accent-ember)] px-4 text-xs font-semibold text-[var(--ink-on-ember)] hover:brightness-105 disabled:opacity-60"
              >
                {loading ? "Running..." : "Evaluate Query"}
              </button>
            </div>
          </div>
        )}

        {evalMode === "cranfield_single" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--border-hairline)] pt-4">
            <select
              value={selectedQueryId}
              onChange={(e) => setSelectedQueryId(e.target.value)}
              aria-label="Select Cranfield query"
              className="min-h-[42px] max-w-xl flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
            >
              {cranQueries.map((q) => (
                <option key={q.query_id} value={q.query_id}>
                  Q{q.query_id} (|P|={q.relevant_count}): {q.text.slice(0, 95)}
                </option>
              ))}
            </select>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value as RetrievalModel)}
              aria-label="Model for Cranfield single query"
              className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
            >
              <option value="vsm">VSM (TF-IDF Cosine)</option>
              <option value="fuzzy">Fuzzy Boolean</option>
              <option value="boolean">Strict Boolean</option>
            </select>
            <select
              value={implicitOp}
              onChange={(e) => setImplicitOp(e.target.value as ImplicitOp)}
              aria-label="Implicit operator"
              className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 font-mono text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
            >
              <option value="OR">Implicit OR</option>
              <option value="AND">Implicit AND</option>
            </select>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runCranfieldSingle()}
              className="ux-press min-h-[42px] rounded-xl bg-[var(--accent-ember)] px-4 text-xs font-semibold text-[var(--ink-on-ember)] hover:brightness-105 disabled:opacity-60"
            >
              {loading ? "Running..." : "Evaluate"}
            </button>
          </div>
        )}

        {evalMode === "cranfield_batch" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--border-hairline)] pt-4">
            <select
              value={batchKind}
              onChange={(e) => setBatchKind(e.target.value as "models" | "normalizers")}
              aria-label="Batch comparison axis"
              className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
            >
              <option value="models">Compare Models (VSM vs Fuzzy vs Strict Boolean)</option>
              <option value="normalizers">Compare Normalizers (None vs Porter vs Lemma)</option>
            </select>

            {batchKind === "normalizers" && (
              <select
                value={batchModel}
                onChange={(e) => setBatchModel(e.target.value as "vsm" | "fuzzy")}
                aria-label="Model for normalizer comparison"
                className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
              >
                <option value="vsm">Using VSM</option>
                <option value="fuzzy">Using Fuzzy Boolean</option>
              </select>
            )}

            <select
              value={queryLimit}
              onChange={(e) => setQueryLimit(e.target.value)}
              aria-label="Query sample size"
              className="min-h-[42px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-ember)] focus:outline-none"
            >
              <option value="25">First 25 Queries (Fast)</option>
              <option value="50">First 50 Queries</option>
              <option value="all">All 225 Cranfield Queries</option>
            </select>

            <span className="text-xs text-[var(--ink-secondary)]">
              Stopwords: {config.use_stopwords ? "On" : "Off"} · Boolean Implicit: OR
            </span>

            <button
              type="button"
              disabled={loading}
              onClick={() => void runCranfieldBatch()}
              className="ux-press min-h-[42px] rounded-xl bg-[var(--accent-ember)] px-4 text-xs font-semibold text-[var(--ink-on-ember)] hover:brightness-105 disabled:opacity-60"
            >
              {loading ? "Benchmarking..." : "Run Batch Evaluation"}
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] p-4 text-sm text-[var(--accent-ember-ink)]">
          {error}
        </div>
      )}

      {/* 4-Tile Bento KPI Strip */}
      {evalMode !== "cranfield_batch" && singleResult && (
        <section
          aria-label="Evaluation KPIs"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div
            className="ux-enter rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md"
            style={{ animationDelay: "0ms" }}
          >
            <div className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
              Precision
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--accent-teal-ink)] tabular-nums">
              {finalRank ? finalRank.precision.toFixed(3) : "0.000"}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              {singleResult.relevant_retrieved} / {singleResult.retrieved_count} retrieved
            </div>
          </div>

          <div
            className="ux-enter rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md"
            style={{ animationDelay: "40ms" }}
          >
            <div className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
              Recall
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--ink-primary)] tabular-nums">
              {finalRank ? finalRank.recall.toFixed(3) : "0.000"}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              {singleResult.relevant_retrieved} / {singleResult.total_relevant} total |P|
            </div>
          </div>

          <div
            className="ux-enter rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md"
            style={{ animationDelay: "80ms" }}
          >
            <div className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
              Noise
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--accent-amber)] tabular-nums">
              {finalRank ? finalRank.noise.toFixed(3) : "1.000"}
            </div>
            <div className="mt-1 text-[11px] text-[var(--ink-secondary)]">
              Non-relevant fraction in R
            </div>
          </div>

          <div
            className="ux-enter rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md"
            style={{ animationDelay: "120ms" }}
          >
            <div className="text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
              Silence / MAP@11
            </div>
            <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--accent-ember-ink)] tabular-nums">
              {finalRank ? finalRank.silence.toFixed(3) : "1.000"}
            </div>
            <div className="mt-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
              MAP@11 = {singleResult.avg_precision_11pt.toFixed(4)}
            </div>
          </div>
        </section>
      )}

      {evalMode === "cranfield_batch" && batchSeries.length > 0 && (
        <section
          aria-label="Batch MAP@11 KPIs"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {batchSeries.map((s, idx) => (
            <div
              key={s.label}
              className="ux-enter rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md"
              style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
            >
              <div className="truncate text-[11px] font-semibold tracking-wider text-[var(--ink-secondary)] uppercase">
                {s.label}
              </div>
              <div className="mt-1.5 font-mono text-3xl font-bold tracking-tight text-[var(--accent-teal-ink)] tabular-nums">
                {s.mean_ap_11pt.toFixed(4)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                Mean AP@11 across {s.query_count} queries
              </div>
            </div>
          ))}
        </section>
      )}

      {activeSeriesForChart.length > 0 && (
        <PRChart
          title={
            evalMode === "cranfield_batch"
              ? `Cranfield Mean 11-Point Interpolated P-R (${batchKind})`
              : `11-Point Interpolated Precision-Recall: "${singleResult?.query_text}"`
          }
          series={activeSeriesForChart}
          rawCurve={evalMode !== "cranfield_batch" ? singleResult?.raw_curve : undefined}
        />
      )}

      {evalMode === "live_judge" && singleResult && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-base font-semibold text-[var(--ink-primary)]">
                Pertinence Utilisateur Checklist
              </h3>
              <p className="text-xs text-[var(--ink-secondary)] tabular-nums">
                Marked relevant: {singleResult.relevant_retrieved} / Total |P|: {singleResult.total_relevant} · MAP@11: {singleResult.avg_precision_11pt.toFixed(4)}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            {singleResult.hits.map((hit, idx) => {
              const isRel = judgedRelevant.includes(hit.doc_id);
              const row = singleResult.ranks[idx];
              return (
                <div
                  key={hit.doc_id}
                  className="flex flex-col gap-3 p-3.5 transition-colors hover:bg-[var(--bg-surface)]/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded-md bg-[var(--ink-primary)] px-1.5 py-0.5 font-mono font-semibold text-[var(--bg-canvas)] tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-editorial text-sm font-semibold text-[var(--ink-primary)]">
                        {hit.title}
                      </span>
                      {hit.year && (
                        <span className="font-mono text-[var(--ink-secondary)] tabular-nums">
                          ({hit.year})
                        </span>
                      )}
                      <span className="font-mono text-[var(--accent-teal-ink)] tabular-nums">
                        score {hit.score.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--ink-secondary)]">{hit.snippet}</p>
                    {row && (
                      <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px] text-[var(--ink-secondary)] tabular-nums">
                        <span>P={row.precision.toFixed(3)}</span>
                        <span>R={row.recall.toFixed(3)}</span>
                        <span>Noise={row.noise.toFixed(3)}</span>
                        <span>Silence={row.silence.toFixed(3)}</span>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleDocJudgment(hit.doc_id)}
                    className={`ux-press inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold ${
                      isRel
                        ? "border-[var(--accent-teal-border)] bg-[var(--accent-teal-soft)] text-[var(--accent-teal-ink)]"
                        : "border-[var(--accent-ember-border)] bg-[var(--accent-ember-soft)] text-[var(--accent-ember-ink)]"
                    }`}
                  >
                    {isRel ? (
                      <>
                        <Check className="ux-pop h-3.5 w-3.5" aria-hidden="true" />
                        Pertinent
                      </>
                    ) : (
                      <>
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Non Pertinent
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {evalMode !== "cranfield_batch" && singleResult && singleResult.ranks.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] backdrop-blur-md sm:p-5">
          <h3 className="font-editorial mb-3 text-base font-semibold text-[var(--ink-primary)]">
            Per-Rank Ch. 4 Metrics Table (TD3 Format)
          </h3>
          <div className="max-h-80 overflow-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 z-10 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]">
                <tr>
                  <th className="px-3 py-2 font-medium">Rank</th>
                  <th className="px-3 py-2 font-medium">Doc ID</th>
                  <th className="px-3 py-2 font-medium">Pertinent</th>
                  <th className="px-3 py-2 font-medium">Precision</th>
                  <th className="px-3 py-2 font-medium">Recall</th>
                  <th className="px-3 py-2 font-medium">Noise (1-P)</th>
                  <th className="px-3 py-2 font-medium">Silence (1-R)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)] font-mono">
                {singleResult.ranks.map((r) => (
                  <tr
                    key={r.rank}
                    className={
                      r.relevant
                        ? "bg-[var(--accent-teal-soft)]"
                        : "hover:bg-[var(--bg-surface)]/70"
                    }
                  >
                    <td className="px-3 py-1.5 text-[var(--ink-secondary)]">{r.rank}</td>
                    <td className="px-3 py-1.5 font-semibold text-[var(--ink-primary)]">
                      {r.doc_id}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--accent-teal-ink)]">
                      {r.relevant ? "x" : ""}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--ink-primary)]">
                      {r.precision.toFixed(4)}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--ink-primary)]">
                      {r.recall.toFixed(4)}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--ink-secondary)]">
                      {r.noise.toFixed(4)}
                    </td>
                    <td className="px-3 py-1.5 text-[var(--ink-secondary)]">
                      {r.silence.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};

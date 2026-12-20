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
      <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1 rounded-lg border border-[#E6E1D6] bg-[#F6F4EF] p-1">
            {(
              [
                { id: "live_judge", label: "Live Pertinence Utilisateur (CineSeek)" },
                { id: "cranfield_single", label: "Cranfield Single-Query" },
                { id: "cranfield_batch", label: "Cranfield Multi-Query Batch" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setEvalMode(tab.id);
                  setError(null);
                }}
                className={`ux-press min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold ${
                  evalMode === tab.id
                    ? "bg-[#C84B31] text-white shadow-2xs"
                    : "text-[#625D55] hover:text-[#181715]"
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
                className="ux-press inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E1D6] bg-white px-3 py-1.5 text-xs font-semibold text-[#181715] hover:bg-[#FAF8F4]"
              >
                <Download className="h-3.5 w-3.5 text-[#625D55]" aria-hidden="true" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={handleExportPng}
                className="ux-press inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#181715] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2C28]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export 300-DPI PNG
              </button>
            </div>
          )}
        </div>

        {evalMode === "live_judge" && (
          <div className="mt-4 space-y-3 border-t border-[#F0ECE2] pt-4">
            <p className="text-xs text-[#625D55]">
              Ch. 1 Sec. 4 & Ch. 4: Query the active corpus ({activeCorpusId}), mark each movie Pertinent or Non Pertinent, and watch Precision, Recall, Noise, Silence, and the 11-point interpolated PR curve update live.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={liveQuery}
                onChange={(e) => setLiveQuery(e.target.value)}
                aria-label="Live evaluation query"
                className="min-h-[42px] min-w-[240px] flex-1 rounded-lg border border-[#E6E1D6] bg-[#FAF8F4] px-3 text-sm text-[#181715] focus:border-[#C84B31] focus:bg-white focus:outline-none"
              />
              <select
                value={model}
                onChange={(e) => setModel(e.target.value as RetrievalModel)}
                aria-label="Model for live judge"
                className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs font-semibold text-[#181715]"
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
                className="min-h-[42px] w-36 rounded-lg border border-[#E6E1D6] bg-white px-2.5 font-mono text-xs text-[#181715]"
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setJudgedRelevant([]);
                  void runLiveJudge([]);
                }}
                className="ux-press min-h-[42px] rounded-lg bg-[#C84B31] px-4 text-xs font-semibold text-white hover:bg-[#AD3D25]"
              >
                {loading ? "Running..." : "Evaluate Query"}
              </button>
            </div>
          </div>
        )}

        {evalMode === "cranfield_single" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#F0ECE2] pt-4">
            <select
              value={selectedQueryId}
              onChange={(e) => setSelectedQueryId(e.target.value)}
              aria-label="Select Cranfield query"
              className="min-h-[42px] max-w-xl flex-1 rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs text-[#181715]"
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
              className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs font-semibold text-[#181715]"
            >
              <option value="vsm">VSM (TF-IDF Cosine)</option>
              <option value="fuzzy">Fuzzy Boolean</option>
              <option value="boolean">Strict Boolean</option>
            </select>
            <select
              value={implicitOp}
              onChange={(e) => setImplicitOp(e.target.value as ImplicitOp)}
              aria-label="Implicit operator"
              className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 font-mono text-xs text-[#181715]"
            >
              <option value="OR">Implicit OR</option>
              <option value="AND">Implicit AND</option>
            </select>
            <button
              type="button"
              disabled={loading}
              onClick={() => void runCranfieldSingle()}
              className="min-h-[42px] rounded-lg bg-[#C84B31] px-4 text-xs font-semibold text-white hover:bg-[#AD3D25]"
            >
              {loading ? "Running..." : "Evaluate"}
            </button>
          </div>
        )}

        {evalMode === "cranfield_batch" && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#F0ECE2] pt-4">
            <select
              value={batchKind}
              onChange={(e) => setBatchKind(e.target.value as "models" | "normalizers")}
              aria-label="Batch comparison axis"
              className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs font-semibold text-[#181715]"
            >
              <option value="models">Compare Models (VSM vs Fuzzy vs Strict Boolean)</option>
              <option value="normalizers">Compare Normalizers (None vs Porter vs Lemma)</option>
            </select>

            {batchKind === "normalizers" && (
              <select
                value={batchModel}
                onChange={(e) => setBatchModel(e.target.value as "vsm" | "fuzzy")}
                aria-label="Model for normalizer comparison"
                className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs text-[#181715]"
              >
                <option value="vsm">Using VSM</option>
                <option value="fuzzy">Using Fuzzy Boolean</option>
              </select>
            )}

            <select
              value={queryLimit}
              onChange={(e) => setQueryLimit(e.target.value)}
              aria-label="Query sample size"
              className="min-h-[42px] rounded-lg border border-[#E6E1D6] bg-white px-2.5 text-xs text-[#181715]"
            >
              <option value="25">First 25 Queries (Fast)</option>
              <option value="50">First 50 Queries</option>
              <option value="all">All 225 Cranfield Queries</option>
            </select>

            <span className="text-xs text-[#625D55]">
              Stopwords: {config.use_stopwords ? "On" : "Off"} · Boolean Implicit: OR
            </span>

            <button
              type="button"
              disabled={loading}
              onClick={() => void runCranfieldBatch()}
              className="min-h-[42px] rounded-lg bg-[#C84B31] px-4 text-xs font-semibold text-white hover:bg-[#AD3D25]"
            >
              {loading ? "Benchmarking..." : "Run Batch Evaluation"}
            </button>
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-xl border border-[#C84B31]/35 bg-[#FDF0ED] p-4 text-sm text-[#8F2E1A]">
          {error}
        </div>
      )}

      {/* 4-Card KPI Strip */}
      {evalMode !== "cranfield_batch" && singleResult && (
        <section
          aria-label="Evaluation KPIs"
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          <div className="ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4" style={{ animationDelay: "0ms" }}>
            <div className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Precision (|P ∩ R| / |R|)
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#1F6E6C] tabular-nums">
              {finalRank ? finalRank.precision.toFixed(3) : "0.000"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#625D55] tabular-nums">
              {singleResult.relevant_retrieved} / {singleResult.retrieved_count} retrieved
            </div>
          </div>

          <div className="ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4" style={{ animationDelay: "40ms" }}>
            <div className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Recall (|P ∩ R| / |P|)
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#181715] tabular-nums">
              {finalRank ? finalRank.recall.toFixed(3) : "0.000"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#625D55] tabular-nums">
              {singleResult.relevant_retrieved} / {singleResult.total_relevant} total |P|
            </div>
          </div>

          <div className="ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4" style={{ animationDelay: "80ms" }}>
            <div className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Noise (1 - Precision)
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#8C580D] tabular-nums">
              {finalRank ? finalRank.noise.toFixed(3) : "1.000"}
            </div>
            <div className="mt-0.5 text-[11px] text-[#625D55]">
              Non-relevant fraction in R
            </div>
          </div>

          <div className="ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4" style={{ animationDelay: "120ms" }}>
            <div className="text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
              Silence / MAP@11
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#C84B31] tabular-nums">
              {finalRank ? finalRank.silence.toFixed(3) : "1.000"}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-[#625D55] tabular-nums">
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
              className="ux-enter rounded-xl border border-[#E6E1D6] bg-white p-4"
              style={{ animationDelay: `${Math.min(idx, 5) * 40}ms` }}
            >
              <div className="truncate text-[11px] font-semibold tracking-wider text-[#625D55] uppercase">
                {s.label}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#1F6E6C] tabular-nums">
                {s.mean_ap_11pt.toFixed(4)}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#625D55] tabular-nums">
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
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-editorial text-base font-semibold text-[#181715]">
                Pertinence Utilisateur Checklist (Mark Relevant Movies)
              </h3>
              <p className="text-xs text-[#625D55] tabular-nums">
                Marked relevant: {singleResult.relevant_retrieved} / Total |P|: {singleResult.total_relevant} · MAP@11: {singleResult.avg_precision_11pt.toFixed(4)}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#F0ECE2] overflow-hidden rounded-lg border border-[#E6E1D6]">
            {singleResult.hits.map((hit, idx) => {
              const isRel = judgedRelevant.includes(hit.doc_id);
              const row = singleResult.ranks[idx];
              return (
                <div
                  key={hit.doc_id}
                  className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="rounded bg-[#181715] px-1.5 py-0.5 font-mono text-white tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-editorial text-sm font-semibold text-[#181715]">
                        {hit.title}
                      </span>
                      {hit.year && (
                        <span className="font-mono text-[#625D55]">({hit.year})</span>
                      )}
                      <span className="font-mono text-[#1F6E6C] tabular-nums">
                        score {hit.score.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#625D55]">{hit.snippet}</p>
                    {row && (
                      <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px] text-[#625D55] tabular-nums">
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
                    className={`ux-press inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                      isRel
                        ? "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800"
                        : "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100"
                    }`}
                  >
                    {isRel ? (
                      <>
                        <Check className="ux-pop h-3.5 w-3.5" aria-hidden="true" />
                        Pertinent
                      </>
                    ) : (
                      <>
                        <X className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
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
        <section className="rounded-xl border border-[#E6E1D6] bg-white p-4 sm:p-5">
          <h3 className="font-editorial mb-3 text-base font-semibold text-[#181715]">
            Per-Rank Ch. 4 Metrics Table (TD3 Format)
          </h3>
          <div className="max-h-80 overflow-auto rounded-lg border border-[#E6E1D6]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="sticky top-0 bg-[#FAF8F4] text-[#625D55]">
                <tr>
                  <th className="px-3 py-2">Rank</th>
                  <th className="px-3 py-2">Doc ID</th>
                  <th className="px-3 py-2">Pertinent</th>
                  <th className="px-3 py-2">Precision</th>
                  <th className="px-3 py-2">Recall</th>
                  <th className="px-3 py-2">Noise (1-P)</th>
                  <th className="px-3 py-2">Silence (1-R)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0ECE2] font-mono">
                {singleResult.ranks.map((r) => (
                  <tr key={r.rank} className={r.relevant ? "bg-[#EFF7F6]" : ""}>
                    <td className="px-3 py-1.5">{r.rank}</td>
                    <td className="px-3 py-1.5 font-semibold text-[#181715]">{r.doc_id}</td>
                    <td className="px-3 py-1.5">{r.relevant ? "x" : ""}</td>
                    <td className="px-3 py-1.5">{r.precision.toFixed(4)}</td>
                    <td className="px-3 py-1.5">{r.recall.toFixed(4)}</td>
                    <td className="px-3 py-1.5">{r.noise.toFixed(4)}</td>
                    <td className="px-3 py-1.5">{r.silence.toFixed(4)}</td>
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

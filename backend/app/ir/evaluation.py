"""Ch. 4 IR evaluation metrics, 11-point interpolated PR curves, and CSV/PNG exports."""

from __future__ import annotations

import csv
import io
from typing import Literal

from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from pydantic import BaseModel

from backend.app.ir.indexer import DocumentRecord, InvertedIndex, build_index
from backend.app.ir.models import run_search
from backend.app.ir.preprocessing import IndexConfig


class RankMetricRow(BaseModel):
    rank: int
    doc_id: str
    relevant: bool
    precision: float
    recall: float
    noise: float
    silence: float


class InterpolatedPoint(BaseModel):
    recall: float
    precision: float


class SingleEvalResponse(BaseModel):
    total_relevant: int
    retrieved_count: int
    relevant_retrieved: int
    ranks: list[RankMetricRow]
    raw_curve: list[InterpolatedPoint]
    interpolated_11pt: list[InterpolatedPoint]
    avg_precision_11pt: float


class BatchSeries(BaseModel):
    label: str
    query_count: int
    interpolated_11pt: list[InterpolatedPoint]
    mean_ap_11pt: float


def compute_eval_from_ranked_docs(
    ranked_doc_ids: list[str],
    relevant_set: set[str],
    total_relevant_override: int | None = None,
) -> SingleEvalResponse:
    total_rel = (
        total_relevant_override if total_relevant_override is not None else len(relevant_set)
    )
    ranks: list[RankMetricRow] = []
    raw_curve: list[InterpolatedPoint] = []
    rel_so_far = 0

    for rank, doc_id in enumerate(ranked_doc_ids, start=1):
        is_rel = doc_id in relevant_set
        if is_rel:
            rel_so_far += 1
        precision = rel_so_far / rank
        recall = (rel_so_far / total_rel) if total_rel > 0 else 0.0
        noise = 1.0 - precision
        silence = 1.0 - recall
        ranks.append(
            RankMetricRow(
                rank=rank,
                doc_id=doc_id,
                relevant=is_rel,
                precision=round(precision, 6),
                recall=round(recall, 6),
                noise=round(noise, 6),
                silence=round(silence, 6),
            )
        )
        raw_curve.append(
            InterpolatedPoint(recall=round(recall, 6), precision=round(precision, 6))
        )

    interp: list[InterpolatedPoint] = []
    for step in range(11):
        target_r = step / 10.0
        if total_rel <= 0:
            p_val = 0.0
        else:
            eligible = [r.precision for r in ranks if (r.recall + 1e-12) >= target_r]
            p_val = max(eligible) if eligible else 0.0
        interp.append(InterpolatedPoint(recall=target_r, precision=round(p_val, 6)))

    avg_11pt = round(sum(pt.precision for pt in interp) / 11.0, 6)
    return SingleEvalResponse(
        total_relevant=total_rel,
        retrieved_count=len(ranked_doc_ids),
        relevant_retrieved=rel_so_far,
        ranks=ranks,
        raw_curve=raw_curve,
        interpolated_11pt=interp,
        avg_precision_11pt=avg_11pt,
    )


def _mean_series(label: str, evals: list[SingleEvalResponse]) -> BatchSeries:
    count = len(evals)
    if count == 0:
        pts = [InterpolatedPoint(recall=s / 10.0, precision=0.0) for s in range(11)]
        return BatchSeries(label=label, query_count=0, interpolated_11pt=pts, mean_ap_11pt=0.0)

    pts: list[InterpolatedPoint] = []
    for s in range(11):
        avg_p = sum(e.interpolated_11pt[s].precision for e in evals) / count
        pts.append(InterpolatedPoint(recall=s / 10.0, precision=round(avg_p, 6)))
    map_11pt = round(sum(p.precision for p in pts) / 11.0, 6)
    return BatchSeries(
        label=label,
        query_count=count,
        interpolated_11pt=pts,
        mean_ap_11pt=map_11pt,
    )


def _filter_eval_queries(
    queries: list[dict], qrels: dict[str, list[str]], query_limit: int | None
) -> list[tuple[str, str, set[str]]]:
    selected: list[tuple[str, str, set[str]]] = []
    for q in queries:
        qid = str(q["query_id"])
        rel = set(qrels.get(qid, []))
        if rel:
            selected.append((qid, q["text"], rel))
            if query_limit is not None and len(selected) >= query_limit:
                break
    return selected


def evaluate_batch_models(
    index: InvertedIndex,
    queries: list[dict],
    qrels: dict[str, list[str]],
    top_k: int = 100,
    query_limit: int | None = None,
    implicit_op: Literal["AND", "OR"] = "OR",
) -> list[BatchSeries]:
    eval_queries = _filter_eval_queries(queries, qrels, query_limit)
    model_names: list[tuple[Literal["vsm", "fuzzy", "boolean"], str]] = [
        ("vsm", "VSM (TF-IDF + Cosine)"),
        ("fuzzy", f"Fuzzy Boolean (implicit {implicit_op})"),
        ("boolean", f"Strict Boolean (unranked, implicit {implicit_op})"),
    ]
    buckets: dict[str, list[SingleEvalResponse]] = {m: [] for m, _ in model_names}

    for _, q_text, rel_set in eval_queries:
        _, _, res = run_search(
            index,
            q_text,
            model="all",
            implicit_op=implicit_op,
            top_k=top_k,
        )
        for m_key, _ in model_names:
            ranked_ids = [h.doc_id for h in res[m_key].hits]
            buckets[m_key].append(compute_eval_from_ranked_docs(ranked_ids, rel_set))

    return [_mean_series(label, buckets[m_key]) for m_key, label in model_names]


def evaluate_batch_normalizers(
    docs: list[DocumentRecord],
    base_config: IndexConfig,
    queries: list[dict],
    qrels: dict[str, list[str]],
    model: Literal["vsm", "fuzzy"] = "vsm",
    top_k: int = 100,
    query_limit: int | None = None,
    implicit_op: Literal["AND", "OR"] = "OR",
) -> list[BatchSeries]:
    eval_queries = _filter_eval_queries(queries, qrels, query_limit)
    modes: list[tuple[Literal["none", "porter", "lemmatize"], str]] = [
        ("none", "No Normalization"),
        ("porter", "Porter Stemming"),
        ("lemmatize", "Lemmatization (POS + WordNet)"),
    ]
    series: list[BatchSeries] = []
    for norm_mode, label in modes:
        cfg = IndexConfig(
            use_stopwords=base_config.use_stopwords,
            max_df_ratio=base_config.max_df_ratio,
            normalization=norm_mode,
        )
        idx = build_index(docs, cfg)
        evals: list[SingleEvalResponse] = []
        for _, q_text, rel_set in eval_queries:
            _, _, res = run_search(
                idx,
                q_text,
                model=model,
                implicit_op=implicit_op,
                top_k=top_k,
            )
            ranked_ids = [h.doc_id for h in res[model].hits]
            evals.append(compute_eval_from_ranked_docs(ranked_ids, rel_set))
        series.append(_mean_series(f"{label} ({model.upper()})", evals))
    return series


def render_eval_csv(
    single: SingleEvalResponse | None, series: list[BatchSeries]
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)

    if single is not None:
        writer.writerow(["Per-Rank Evaluation"])
        writer.writerow(["Rank", "Doc ID", "Relevant", "Precision", "Recall", "Noise", "Silence"])
        for row in single.ranks:
            writer.writerow(
                [row.rank, row.doc_id, int(row.relevant), row.precision, row.recall, row.noise, row.silence]
            )
        writer.writerow([])
        writer.writerow(["11-Point Interpolated Precision-Recall"])
        writer.writerow(["Recall", "Precision"])
        for pt in single.interpolated_11pt:
            writer.writerow([pt.recall, pt.precision])
        writer.writerow([])

    if series:
        writer.writerow(["Interpolated 11-Point Comparison"])
        writer.writerow(["Series", "Queries", "MAP@11", "Recall", "Precision"])
        for s in series:
            for pt in s.interpolated_11pt:
                writer.writerow([s.label, s.query_count, s.mean_ap_11pt, pt.recall, pt.precision])

    return buf.getvalue()


def render_eval_png(
    title: str,
    series: list[BatchSeries],
    raw_curve: list[InterpolatedPoint] | None = None,
) -> bytes:
    fig = Figure(figsize=(7.5, 4.8), dpi=300)
    canvas = FigureCanvasAgg(fig)
    ax = fig.add_subplot(111)

    palette = ["#1D4ED8", "#0F766E", "#D97706", "#7C3AED"]
    for idx, s in enumerate(series):
        xs = [pt.recall for pt in s.interpolated_11pt]
        ys = [pt.precision for pt in s.interpolated_11pt]
        color = palette[idx % len(palette)]
        ax.plot(
            xs,
            ys,
            marker="o",
            linewidth=2.0,
            markersize=4.5,
            color=color,
            label=f"{s.label} (MAP@11={s.mean_ap_11pt:.3f})",
        )

    if raw_curve:
        ax.plot(
            [pt.recall for pt in raw_curve],
            [pt.precision for pt in raw_curve],
            linestyle="--",
            marker="x",
            linewidth=1.2,
            color="#64748B",
            label="Raw P-R",
        )

    ax.set_title(title, fontsize=12, fontweight="bold", pad=10)
    ax.set_xlabel("Recall (Rappel)", fontsize=10)
    ax.set_ylabel("Precision (Précision)", fontsize=10)
    ax.set_xlim(-0.02, 1.02)
    ax.set_ylim(-0.02, 1.05)
    ax.grid(True, linestyle=":", alpha=0.6)
    ax.legend(loc="best", fontsize=8.5, frameon=True)
    fig.tight_layout()

    buf = io.BytesIO()
    canvas.print_png(buf)
    return buf.getvalue()

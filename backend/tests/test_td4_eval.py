import pytest

from backend.app.ir.evaluation import (
    BatchSeries,
    InterpolatedPoint,
    compute_eval_from_ranked_docs,
    render_eval_csv,
    render_eval_png,
)


def test_td4_ex1_exact_pr_and_11pt_interpolation():
    ranked = ["588", "620", "700", "344", "223", "676", "987", "346", "222", "100"]
    relevant = {"588", "620", "700", "676", "222"}
    res = compute_eval_from_ranked_docs(ranked, relevant, total_relevant_override=10)

    assert res.total_relevant == 10
    assert res.retrieved_count == 10
    assert res.relevant_retrieved == 5

    assert res.ranks[0].precision == pytest.approx(1.0)
    assert res.ranks[0].recall == pytest.approx(0.1)
    assert res.ranks[0].noise == pytest.approx(0.0)
    assert res.ranks[0].silence == pytest.approx(0.9)

    assert res.ranks[5].precision == pytest.approx(4 / 6)
    assert res.ranks[5].recall == pytest.approx(0.4)

    assert res.ranks[8].precision == pytest.approx(5 / 9)
    assert res.ranks[8].recall == pytest.approx(0.5)

    interp = {round(pt.recall, 1): pt.precision for pt in res.interpolated_11pt}
    for r in [0.0, 0.1, 0.2, 0.3]:
        assert interp[r] == pytest.approx(1.0)
    assert interp[0.4] == pytest.approx(4 / 6, abs=1e-4)
    assert interp[0.5] == pytest.approx(5 / 9, abs=1e-4)
    for r in [0.6, 0.7, 0.8, 0.9, 1.0]:
        assert interp[r] == pytest.approx(0.0)


def test_td4_ex2_system_a_vs_system_b():
    relevant = {"101", "110", "402", "200"}
    sys_a = ["101", "230", "110", "543", "321", "402", "768", "890", "200", "122"]
    sys_b = ["402", "321", "230", "110", "768", "122", "890", "101", "543", "200"]

    res_a = compute_eval_from_ranked_docs(sys_a, relevant, total_relevant_override=6)
    res_b = compute_eval_from_ranked_docs(sys_b, relevant, total_relevant_override=6)
    assert res_a.avg_precision_11pt > res_b.avg_precision_11pt


def test_empty_relevant_set_zero_safe():
    res = compute_eval_from_ranked_docs(["D1", "D2"], set())
    assert res.total_relevant == 0
    assert res.ranks[0].recall == 0.0
    assert res.ranks[0].silence == 1.0
    assert all(pt.precision == 0.0 for pt in res.interpolated_11pt)


def test_render_eval_png_and_csv():
    series = [
        BatchSeries(
            label="VSM",
            query_count=1,
            interpolated_11pt=[InterpolatedPoint(recall=r / 10.0, precision=1.0 - r / 20.0) for r in range(11)],
            mean_ap_11pt=0.75,
        )
    ]
    csv_text = render_eval_csv(None, series)
    assert "VSM" in csv_text
    png = render_eval_png("Test PR Curve", series)
    assert png.startswith(b"\x89PNG\r\n\x1a\n")

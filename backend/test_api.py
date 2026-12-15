"""Pytest & standalone verification suite for CreditLens AI backend and ML pipeline."""

from __future__ import annotations

import sys
import warnings
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.main import app, assign_risk_tier, split_baseline_and_current
from ml.train import ENGINEERED_COLUMNS, engineer_features

# 23 raw inputs + 7 engineered, minus SEX and AGE, which the model excludes.
EXPECTED_FEATURE_COUNT = 28

# Scores of the bundled model for the three reference payloads below. A library upgrade
# that changes how the pickled model predicts will fail this check in CI.
GOLDEN_PROBABILITIES = {
    "low": 0.1033,
    "medium": 0.3433,
    "high": 0.6614,
}

LOW_RISK_PAYLOAD = {
    "LIMIT_BAL": 350000,
    "SEX": 2,
    "EDUCATION": 1,
    "MARRIAGE": 1,
    "AGE": 36,
    "PAY_0": -1,
    "PAY_2": -1,
    "PAY_3": -1,
    "PAY_4": -1,
    "PAY_5": -1,
    "PAY_6": -1,
    "BILL_AMT1": 4000,
    "BILL_AMT2": 3500,
    "BILL_AMT3": 3200,
    "BILL_AMT4": 3000,
    "BILL_AMT5": 2800,
    "BILL_AMT6": 2500,
    "PAY_AMT1": 4000,
    "PAY_AMT2": 3500,
    "PAY_AMT3": 3200,
    "PAY_AMT4": 3000,
    "PAY_AMT5": 2800,
    "PAY_AMT6": 2500,
}

MEDIUM_RISK_PAYLOAD = {
    "LIMIT_BAL": 60000,
    "SEX": 2,
    "EDUCATION": 2,
    "MARRIAGE": 2,
    "AGE": 29,
    "PAY_0": 1,
    "PAY_2": 2,
    "PAY_3": 0,
    "PAY_4": 0,
    "PAY_5": 0,
    "PAY_6": 0,
    "BILL_AMT1": 51000,
    "BILL_AMT2": 49000,
    "BILL_AMT3": 47000,
    "BILL_AMT4": 45000,
    "BILL_AMT5": 43000,
    "BILL_AMT6": 41000,
    "PAY_AMT1": 1500,
    "PAY_AMT2": 1000,
    "PAY_AMT3": 1800,
    "PAY_AMT4": 1800,
    "PAY_AMT5": 1500,
    "PAY_AMT6": 1500,
}

HIGH_RISK_PAYLOAD = {
    "LIMIT_BAL": 20000,
    "SEX": 1,
    "EDUCATION": 3,
    "MARRIAGE": 2,
    "AGE": 24,
    "PAY_0": 3,
    "PAY_2": 3,
    "PAY_3": 2,
    "PAY_4": 2,
    "PAY_5": 2,
    "PAY_6": 2,
    "BILL_AMT1": 19500,
    "BILL_AMT2": 19200,
    "BILL_AMT3": 19000,
    "BILL_AMT4": 18800,
    "BILL_AMT5": 18500,
    "BILL_AMT6": 18000,
    "PAY_AMT1": 0,
    "PAY_AMT2": 0,
    "PAY_AMT3": 500,
    "PAY_AMT4": 0,
    "PAY_AMT5": 0,
    "PAY_AMT6": 0,
}


def _assert_predict_payload(data: dict, expected_tier: str) -> None:
    assert 0.0 <= data["default_probability"] <= 1.0
    assert data["risk_tier"] == expected_tier
    assert isinstance(data["base_value"], float)

    eng = data["engineered_features"]
    assert set(eng.keys()) == set(ENGINEERED_COLUMNS)

    contribs = data["shap_contributions"]
    assert len(contribs) == 10
    abs_vals = [abs(item["shap_value"]) for item in contribs]
    assert abs_vals == sorted(abs_vals, reverse=True)
    for item in contribs:
        assert item["direction"] in {"increases_risk", "decreases_risk"}


def _assert_drift_payload(data: dict, expected_scenario: str) -> None:
    assert data["scenario"] == expected_scenario
    assert isinstance(data["dataset_drift_detected"], bool)
    assert data["total_features"] == EXPECTED_FEATURE_COUNT
    assert len(data["features"]) == EXPECTED_FEATURE_COUNT
    assert isinstance(data["drifted_features_count"], int)
    assert 0.0 <= data["drift_share"] <= 1.0
    assert isinstance(data["cached"], bool)

    for feat in data["features"]:
        assert set(feat.keys()) == {
            "feature",
            "drift_detected",
            "drift_score",
            "stattest_name",
            "ref_mean",
            "curr_mean",
        }


def test_feature_engineering_zero_bill_and_code_normalization() -> None:
    """Verify PAY_TO_BILL_RATIO does not explode on zero bills and UCI codes normalize."""
    df = pd.DataFrame(
        [
            {
                **LOW_RISK_PAYLOAD,
                "EDUCATION": 6,
                "MARRIAGE": 0,
                "BILL_AMT1": 0.0,
                "PAY_AMT1": 15000.0,
            }
        ]
    )
    out = engineer_features(df)
    assert out["EDUCATION"].iloc[0] == 4
    assert out["MARRIAGE"].iloc[0] == 3
    assert 0.0 <= out["PAY_TO_BILL_RATIO"].iloc[0] <= 1.0
    assert out["DELINQUENT_MONTHS"].iloc[0] == 0.0


def test_health_and_cors() -> None:
    """Health endpoint returns 30 features, model metrics, and scoped CORS headers."""
    with TestClient(app) as client:
        resp = client.get("/health", headers={"Origin": "http://localhost:5173"})
        assert resp.status_code == 200
        assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"

        vercel_resp = client.get(
            "/health", headers={"Origin": "https://creditlens-ai.vercel.app"}
        )
        assert (
            vercel_resp.headers.get("access-control-allow-origin")
            == "https://creditlens-ai.vercel.app"
        )

        untrusted = client.get("/health", headers={"Origin": "https://evil.example.com"})
        assert untrusted.headers.get("access-control-allow-origin") is None

        preview_origin = "https://credit-lens-ai-git-feature-abc123-team.vercel.app"
        preview = client.get("/health", headers={"Origin": preview_origin})
        assert preview.headers.get("access-control-allow-origin") == preview_origin

        other_vercel = client.get("/health", headers={"Origin": "https://evil.vercel.app"})
        assert other_vercel.headers.get("access-control-allow-origin") is None

        data = resp.json()
        assert data["status"] == "ok"
        assert data["model_loaded"] is True
        assert data["feature_count"] == EXPECTED_FEATURE_COUNT
        assert data["metrics"] is not None
        assert data["metrics"]["test_ece"] < 0.03


def test_predict_risk_tiers_and_partial_payload() -> None:
    """Predict endpoint handles partial updates and scores Low/Medium/High tiers cleanly."""
    with TestClient(app) as client:
        partial_resp = client.post("/predict", json={"LIMIT_BAL": 150000})
        assert partial_resp.status_code == 200

        low_resp = client.post("/predict", json=LOW_RISK_PAYLOAD)
        assert low_resp.status_code == 200
        _assert_predict_payload(low_resp.json(), "Low")

        med_resp = client.post("/predict", json=MEDIUM_RISK_PAYLOAD)
        assert med_resp.status_code == 200
        _assert_predict_payload(med_resp.json(), "Medium")

        high_resp = client.post("/predict", json=HIGH_RISK_PAYLOAD)
        assert high_resp.status_code == 200
        _assert_predict_payload(high_resp.json(), "High")


def test_predict_matches_golden_probabilities() -> None:
    """The bundled model scores the reference payloads exactly as when it was trained."""
    with TestClient(app) as client:
        for name, payload in (
            ("low", LOW_RISK_PAYLOAD),
            ("medium", MEDIUM_RISK_PAYLOAD),
            ("high", HIGH_RISK_PAYLOAD),
        ):
            prob = client.post("/predict", json=payload).json()["default_probability"]
            assert abs(prob - GOLDEN_PROBABILITIES[name]) < 1e-3, (name, prob)


def test_model_ignores_sex_and_age() -> None:
    """Protected attributes are accepted by the API but never change the score."""
    with TestClient(app) as client:
        base = client.post("/predict", json=MEDIUM_RISK_PAYLOAD).json()
        changed = client.post(
            "/predict", json={**MEDIUM_RISK_PAYLOAD, "SEX": 1, "AGE": 70}
        ).json()
        assert changed["default_probability"] == base["default_probability"]
        assert "SEX" not in app.state.feature_names
        assert "AGE" not in app.state.feature_names
        assert client.get("/health").json()["excluded_features"] == ["SEX", "AGE"]


def test_later_payments_never_lower_risk() -> None:
    """Monotone constraints: a worse repayment status can only keep or raise the score."""
    with TestClient(app) as client:
        for key in ("PAY_0", "PAY_2", "PAY_6"):
            previous = -1.0
            for status in range(-2, 9):
                prob = client.post(
                    "/predict", json={**MEDIUM_RISK_PAYLOAD, key: status}
                ).json()["default_probability"]
                assert prob >= previous - 1e-9, (key, status, prob, previous)
                previous = prob


def test_risk_tiers_follow_thresholds() -> None:
    """Tiers use the saved thresholds, and the API reports the ones it uses."""
    assert assign_risk_tier(0.20) == "Low"
    assert assign_risk_tier(0.40) == "Medium"
    assert assign_risk_tier(0.60) == "High"
    custom = {"low_max": 0.10, "medium_max": 0.30}
    assert assign_risk_tier(0.20, custom) == "Medium"
    assert assign_risk_tier(0.40, custom) == "High"

    with TestClient(app) as client:
        data = client.get("/health").json()
        assert data["risk_thresholds"] == {"low_max": 0.25, "medium_max": 0.55}
        assert data["fairness_audit"]["by_sex"]["disparate_impact_ratio"] > 0.8


def test_drift_baseline_never_overlaps_current_pool() -> None:
    """Simulated batches must not reuse baseline rows, or "healthy" compares data to itself."""
    with TestClient(app) as client:
        client.get("/health")
        baseline = app.state.reference_data
        pool = app.state.current_pool
        assert len(baseline) > 0 and len(pool) > 0
        # Distinct clients can share an identical inactive profile (all zeros), so allow
        # a handful of value-level matches, but nothing like a reused sample.
        merged = baseline.merge(pool.drop_duplicates(), how="inner")
        assert len(merged) / len(pool) < 0.01

    reference = pd.DataFrame({"a": range(10), "b": range(10, 20)})
    base, current = split_baseline_and_current(reference, None)
    assert len(base) == 5 and len(current) == 5
    assert set(base["a"]).isdisjoint(set(current["a"]))

    holdout = pd.DataFrame({"a": [99], "b": [100]})
    base, current = split_baseline_and_current(reference, holdout)
    assert len(base) == 10 and current["a"].tolist() == [99]


def test_predict_rejects_invalid_inputs() -> None:
    """Out-of-range UCI fields are rejected cleanly with HTTP 422."""
    with TestClient(app) as client:
        for invalid in (
            {"LIMIT_BAL": 0},
            {"SEX": 99},
            {"EDUCATION": -1},
            {"MARRIAGE": 5},
            {"AGE": 12},
            {"PAY_0": 25},
            {"PAY_AMT1": -100},
        ):
            resp = client.post("/predict", json=invalid)
            assert resp.status_code == 422, f"Expected 422 for {invalid}, got {resp.status_code}"


def test_drift_summary_scenarios_caching_and_no_scipy_warnings() -> None:
    """Drift scenarios validate cleanly, cache on repeat calls, and emit zero RuntimeWarnings."""
    with TestClient(app) as client:
        app.state.drift_cache.clear()
        with warnings.catch_warnings(record=True) as caught:
            warnings.simplefilter("always", RuntimeWarning)
            for scenario in ("healthy", "moderate", "severe"):
                first = client.get("/drift-summary", params={"scenario": scenario})
                assert first.status_code == 200
                first_data = first.json()
                _assert_drift_payload(first_data, scenario)
                assert first_data["cached"] is False

                second = client.get("/drift-summary", params={"scenario": scenario})
                assert second.status_code == 200
                second_data = second.json()
                assert second_data["cached"] is True
                assert (
                    second_data["drifted_features_count"]
                    == first_data["drifted_features_count"]
                )

                if scenario == "healthy":
                    assert first_data["dataset_drift_detected"] is False
                elif scenario == "moderate":
                    assert first_data["drifted_features_count"] > 0
                elif scenario == "severe":
                    assert first_data["dataset_drift_detected"] is True
                    assert first_data["drift_share"] >= 0.5

        runtime_warnings = [w for w in caught if issubclass(w.category, RuntimeWarning)]
        assert len(runtime_warnings) == 0, f"Unexpected RuntimeWarnings: {runtime_warnings}"


def test_drift_analyze_custom_batch() -> None:
    """Custom batch drift endpoint validates min batch size and runs Evidently live."""
    with TestClient(app) as client:
        too_small = client.post("/drift-analyze", json={"records": [HIGH_RISK_PAYLOAD] * 5})
        assert too_small.status_code == 422

        varied_batch = [
            {
                **HIGH_RISK_PAYLOAD,
                "LIMIT_BAL": 15000 + (i * 1500),
                "AGE": 22 + (i % 10),
                "BILL_AMT1": 14000 + (i * 1200),
                "PAY_AMT1": (i % 4) * 250,
            }
            for i in range(25)
        ]
        valid_batch = client.post("/drift-analyze", json={"records": varied_batch})
        assert valid_batch.status_code == 200
        data = valid_batch.json()
        _assert_drift_payload(data, "custom")
        assert data["dataset_drift_detected"] is True


def test_gradio_mount_entrypoint_if_installed() -> None:
    """Verify app.py mounts Gradio cleanly on FastAPI without breaking API routes."""
    try:
        from app import app as mounted_app
    except ImportError:
        return

    with TestClient(mounted_app) as client:
        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["feature_count"] == EXPECTED_FEATURE_COUNT

        root_resp = client.get("/")
        assert root_resp.status_code == 200


def main() -> None:
    """Run all checks directly without requiring pytest."""
    test_feature_engineering_zero_bill_and_code_normalization()
    test_health_and_cors()
    test_predict_risk_tiers_and_partial_payload()
    test_predict_matches_golden_probabilities()
    test_model_ignores_sex_and_age()
    test_later_payments_never_lower_risk()
    test_risk_tiers_follow_thresholds()
    test_drift_baseline_never_overlaps_current_pool()
    test_predict_rejects_invalid_inputs()
    test_drift_summary_scenarios_caching_and_no_scipy_warnings()
    test_drift_analyze_custom_batch()
    test_gradio_mount_entrypoint_if_installed()
    print("All CreditLens AI backend verification tests passed!")


if __name__ == "__main__":
    main()

"""Verification script for CreditLens AI FastAPI endpoints."""

import json
from pathlib import Path
import sys

from fastapi.testclient import TestClient

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.main import app


def verify_predict_payload(data: dict, expected_tier: str) -> None:
    """Validate structure, ordering, and risk tier of a /predict response."""
    assert 0.0 <= data["default_probability"] <= 1.0
    assert data["risk_tier"] == expected_tier
    assert isinstance(data["base_value"], float)

    eng = data["engineered_features"]
    assert set(eng.keys()) == {
        "UTILIZATION_RATIO",
        "AVG_PAY_DELAY",
        "PAY_TO_BILL_RATIO",
    }

    contribs = data["shap_contributions"]
    assert len(contribs) == 10
    abs_vals = [abs(item["shap_value"]) for item in contribs]
    assert abs_vals == sorted(abs_vals, reverse=True)
    for item in contribs:
        assert item["direction"] in {"increases_risk", "decreases_risk"}


def verify_drift_payload(data: dict, expected_scenario: str) -> None:
    """Validate schema and consistency of a /drift-summary response."""
    assert data["scenario"] == expected_scenario
    assert isinstance(data["dataset_drift_detected"], bool)
    assert data["total_features"] == 26
    assert len(data["features"]) == 26
    assert isinstance(data["drifted_features_count"], int)
    assert 0.0 <= data["drift_share"] <= 1.0

    for feat in data["features"]:
        assert set(feat.keys()) == {
            "feature",
            "drift_detected",
            "drift_score",
            "stattest_name",
            "ref_mean",
            "curr_mean",
        }
        assert isinstance(feat["drift_detected"], bool)
        assert isinstance(feat["drift_score"], float)
        assert isinstance(feat["stattest_name"], str)
        assert isinstance(feat["ref_mean"], float)
        assert isinstance(feat["curr_mean"], float)


def main() -> None:
    """Execute end-to-end endpoint checks using FastAPI TestClient."""
    with TestClient(app) as client:
        # 1. Health check + CORS check
        health_resp = client.get("/health", headers={"Origin": "http://localhost:5173"})
        assert health_resp.status_code == 200
        assert health_resp.headers.get("access-control-allow-origin") == "*"
        health_data = health_resp.json()
        assert health_data == {
            "status": "ok",
            "model_loaded": True,
            "feature_count": 26,
        }
        print("=== GET /health ===")
        print(json.dumps(health_data, indent=2))

        # 2. Partial slider update / defaults check
        partial_resp = client.post("/predict", json={"LIMIT_BAL": 150000})
        assert partial_resp.status_code == 200

        # 3. Low-risk applicant prediction
        low_risk_payload = {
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
        low_resp = client.post("/predict", json=low_risk_payload)
        assert low_resp.status_code == 200
        low_data = low_resp.json()
        verify_predict_payload(low_data, "Low")
        print("\n=== POST /predict (Low Risk) ===")
        print(json.dumps(low_data, indent=2))

        # 4. High-risk applicant prediction
        high_risk_payload = {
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
        high_resp = client.post("/predict", json=high_risk_payload)
        assert high_resp.status_code == 200
        high_data = high_resp.json()
        verify_predict_payload(high_data, "High")
        print("\n=== POST /predict (High Risk) ===")
        print(json.dumps(high_data, indent=2))

        # 5. Drift summary across all three scenarios
        for scenario in ("healthy", "moderate", "severe"):
            drift_resp = client.get("/drift-summary", params={"scenario": scenario})
            assert drift_resp.status_code == 200
            drift_data = drift_resp.json()
            verify_drift_payload(drift_data, scenario)

            if scenario == "healthy":
                assert drift_data["dataset_drift_detected"] is False
            elif scenario == "moderate":
                assert drift_data["drifted_features_count"] > 0
            elif scenario == "severe":
                assert drift_data["dataset_drift_detected"] is True
                assert drift_data["drift_share"] >= 0.5

            summary_preview = {
                "scenario": drift_data["scenario"],
                "dataset_drift_detected": drift_data["dataset_drift_detected"],
                "drifted_features_count": drift_data["drifted_features_count"],
                "total_features": drift_data["total_features"],
                "drift_share": round(drift_data["drift_share"], 4),
                "sample_features": drift_data["features"][:3],
            }
            print(f"\n=== GET /drift-summary?scenario={scenario} ===")
            print(json.dumps(summary_preview, indent=2))

        print("\nAll FastAPI endpoint verification checks passed!")


if __name__ == "__main__":
    main()

"""FastAPI backend for CreditLens AI predictions, SHAP explanations, and drift monitoring."""

from contextlib import asynccontextmanager
from pathlib import Path
import sys
from typing import Any

from evidently import Report
from evidently.presets import DataDriftPreset
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware
import joblib
import numpy as np
import pandas as pd
import shap

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.schemas import (
    ApplicantInput,
    DriftScenario,
    DriftSummaryResponse,
    EngineeredFeatures,
    FeatureDrift,
    HealthResponse,
    PredictResponse,
    RiskTier,
    ShapContribution,
)
from ml.train import engineer_features

MODEL_PATH = PROJECT_ROOT / "ml" / "artifacts" / "model.joblib"
REFERENCE_DATA_PATH = PROJECT_ROOT / "ml" / "artifacts" / "reference_data.parquet"

ENGINEERED_COLUMNS = ("UTILIZATION_RATIO", "AVG_PAY_DELAY", "PAY_TO_BILL_RATIO")
MONETARY_COLUMNS = (
    "LIMIT_BAL",
    "BILL_AMT1",
    "BILL_AMT2",
    "BILL_AMT3",
    "BILL_AMT4",
    "BILL_AMT5",
    "BILL_AMT6",
    "PAY_AMT1",
    "PAY_AMT2",
    "PAY_AMT3",
    "PAY_AMT4",
    "PAY_AMT5",
    "PAY_AMT6",
)
PAY_COLUMNS = ("PAY_0", "PAY_2", "PAY_3", "PAY_4", "PAY_5", "PAY_6")
BILL_COLUMNS = (
    "BILL_AMT1",
    "BILL_AMT2",
    "BILL_AMT3",
    "BILL_AMT4",
    "BILL_AMT5",
    "BILL_AMT6",
)
PAY_AMT_COLUMNS = (
    "PAY_AMT1",
    "PAY_AMT2",
    "PAY_AMT3",
    "PAY_AMT4",
    "PAY_AMT5",
    "PAY_AMT6",
)


def load_app_state(target_app: FastAPI) -> None:
    """Load model bundle, reference dataset, and SHAP explainer once."""
    if getattr(target_app.state, "artifacts_loaded", False):
        return

    bundle = joblib.load(MODEL_PATH)
    model = bundle["model"]
    feature_names = list(bundle["feature_names"])
    reference_data = pd.read_parquet(REFERENCE_DATA_PATH)[feature_names]
    explainer = shap.TreeExplainer(model)

    target_app.state.model = model
    target_app.state.feature_names = feature_names
    target_app.state.reference_data = reference_data
    target_app.state.explainer = explainer
    target_app.state.artifacts_loaded = True


@asynccontextmanager
async def lifespan(target_app: FastAPI):
    """Initialize ML artifacts on application startup."""
    load_app_state(target_app)
    yield


app = FastAPI(
    title="CreditLens AI API",
    description="Explainable Credit Risk Scoring & Data Drift Monitoring API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def assign_risk_tier(probability: float) -> RiskTier:
    """Map default probability to Low (<0.35), Medium (0.35-0.65), or High (>0.65)."""
    if probability < 0.35:
        return "Low"
    if probability <= 0.65:
        return "Medium"
    return "High"


def extract_positive_class_shap(
    explainer: shap.TreeExplainer, X_row: pd.DataFrame
) -> tuple[float, np.ndarray]:
    """Extract positive-class expected value and 1D SHAP values across SHAP versions."""
    raw_shap = explainer.shap_values(X_row)

    if isinstance(raw_shap, list):
        positive_matrix = np.asarray(raw_shap[1] if len(raw_shap) > 1 else raw_shap[0])
        shap_row = positive_matrix[0]
    else:
        shap_arr = np.asarray(raw_shap)
        if shap_arr.ndim == 3:
            class_idx = 1 if shap_arr.shape[2] > 1 else 0
            shap_row = shap_arr[0, :, class_idx]
        elif shap_arr.ndim == 2:
            shap_row = shap_arr[0]
        else:
            shap_row = shap_arr

    expected = explainer.expected_value
    if isinstance(expected, (list, tuple, np.ndarray)):
        expected_arr = np.asarray(expected).ravel()
        base_value = float(expected_arr[1] if len(expected_arr) > 1 else expected_arr[0])
    else:
        base_value = float(expected)

    return base_value, np.asarray(shap_row, dtype=float)


def simulate_production_data(
    reference_data: pd.DataFrame, feature_names: list[str], scenario: DriftScenario
) -> pd.DataFrame:
    """Create a simulated production batch from reference_data for drift monitoring."""
    raw_columns = [col for col in feature_names if col not in ENGINEERED_COLUMNS]
    rng = np.random.default_rng(42)

    current = (
        reference_data[raw_columns]
        .sample(frac=0.8, replace=False, random_state=42)
        .reset_index(drop=True)
    )

    if scenario == "healthy":
        # Perturb only non-zero monetary fields to preserve zero-inflated distributions.
        for col in MONETARY_COLUMNS:
            noise = rng.normal(0.0, 50.0, size=len(current))
            current[col] = current[col] + np.where(current[col] != 0, noise, 0.0)
        current["LIMIT_BAL"] = current["LIMIT_BAL"].clip(lower=1000.0)
    elif scenario == "moderate":
        current["LIMIT_BAL"] = (current["LIMIT_BAL"] * 0.75).clip(lower=1000.0)
        current["PAY_0"] = (current["PAY_0"] + 1).clip(upper=8)
        current["PAY_2"] = (current["PAY_2"] + 1).clip(upper=8)
        current["BILL_AMT1"] = current["BILL_AMT1"] * 1.30 + 10000.0
    elif scenario == "severe":
        current["LIMIT_BAL"] = (current["LIMIT_BAL"] * 0.50).clip(lower=1000.0)
        current["AGE"] = (current["AGE"] - 5).clip(lower=21)
        for col in PAY_COLUMNS:
            current[col] = (current[col] + 2).clip(upper=8)
        for col in BILL_COLUMNS:
            current[col] = current[col] * 1.60 + 25000.0
        for col in PAY_AMT_COLUMNS:
            current[col] = (current[col] * 0.45).clip(lower=0.0)

    engineered = engineer_features(current)
    return engineered[feature_names]


def _is_test_failed(test_entry: dict[str, Any]) -> bool:
    status = test_entry.get("status")
    status_value = getattr(status, "value", status)
    return str(status_value).upper() == "FAIL"


def parse_evidently_drift_report(
    report_dict: dict[str, Any],
    reference_data: pd.DataFrame,
    current_data: pd.DataFrame,
    feature_names: list[str],
    scenario: DriftScenario,
) -> DriftSummaryResponse:
    """Parse an Evidently 0.7.23 Report snapshot dict into DriftSummaryResponse."""
    tests_by_metric_id: dict[str, dict[str, Any]] = {}
    for test in report_dict.get("tests", []):
        metric_id = test.get("metric_config", {}).get("metric_id")
        if metric_id:
            tests_by_metric_id[metric_id] = test

    drifted_count = 0
    drift_share = 0.0
    dataset_drift_detected = False
    feature_entries: dict[str, FeatureDrift] = {}

    for metric in report_dict.get("metrics", []):
        config = metric.get("config", {})
        metric_type = str(config.get("type", ""))
        metric_id = metric.get("id")

        if metric_type.endswith("DriftedColumnsCount"):
            value = metric.get("value", {})
            drifted_count = int(round(float(value.get("count", 0))))
            drift_share = float(value.get("share", 0.0))
            drift_share_threshold = float(config.get("drift_share", 0.5))

            if metric_id in tests_by_metric_id:
                dataset_drift_detected = _is_test_failed(tests_by_metric_id[metric_id])
            else:
                dataset_drift_detected = drift_share >= drift_share_threshold

        elif metric_type.endswith("ValueDrift"):
            col = str(config.get("column", ""))
            method = str(config.get("method", "unknown"))
            threshold = float(config.get("threshold", 0.05))
            score = float(metric.get("value", 0.0))

            if metric_id in tests_by_metric_id:
                drift_detected = _is_test_failed(tests_by_metric_id[metric_id])
            elif "p_value" in method.lower():
                drift_detected = score < threshold
            else:
                drift_detected = score >= threshold

            feature_entries[col] = FeatureDrift(
                feature=col,
                drift_detected=drift_detected,
                drift_score=score,
                stattest_name=method,
                ref_mean=float(reference_data[col].mean()),
                curr_mean=float(current_data[col].mean()),
            )

    ordered_features = [
        feature_entries[name] for name in feature_names if name in feature_entries
    ]
    return DriftSummaryResponse(
        scenario=scenario,
        dataset_drift_detected=dataset_drift_detected,
        drifted_features_count=drifted_count,
        total_features=len(ordered_features),
        drift_share=drift_share,
        features=ordered_features,
    )


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Return service and loaded model status."""
    load_app_state(app)
    return HealthResponse(
        status="ok",
        model_loaded=True,
        feature_count=len(app.state.feature_names),
    )


@app.post("/predict", response_model=PredictResponse)
def predict(applicant: ApplicantInput) -> PredictResponse:
    """Predict default probability and return local SHAP feature attributions."""
    load_app_state(app)
    model = app.state.model
    feature_names: list[str] = app.state.feature_names
    explainer: shap.TreeExplainer = app.state.explainer

    raw_df = pd.DataFrame([applicant.model_dump()])
    engineered_df = engineer_features(raw_df)
    X_row = engineered_df[feature_names]

    default_probability = float(model.predict_proba(X_row)[0][1])
    risk_tier = assign_risk_tier(default_probability)

    base_value, shap_values = extract_positive_class_shap(explainer, X_row)
    row_values = X_row.iloc[0]

    contributions = [
        ShapContribution(
            feature=feat,
            value=float(row_values[feat]),
            shap_value=float(shap_val),
            direction="increases_risk" if shap_val >= 0 else "decreases_risk",
        )
        for feat, shap_val in zip(feature_names, shap_values)
    ]
    contributions.sort(key=lambda item: abs(item.shap_value), reverse=True)

    return PredictResponse(
        default_probability=default_probability,
        risk_tier=risk_tier,
        base_value=base_value,
        engineered_features=EngineeredFeatures(
            UTILIZATION_RATIO=float(row_values["UTILIZATION_RATIO"]),
            AVG_PAY_DELAY=float(row_values["AVG_PAY_DELAY"]),
            PAY_TO_BILL_RATIO=float(row_values["PAY_TO_BILL_RATIO"]),
        ),
        shap_contributions=contributions[:10],
    )


@app.get("/drift-summary", response_model=DriftSummaryResponse)
def drift_summary(
    scenario: DriftScenario = Query(default="moderate"),
) -> DriftSummaryResponse:
    """Run Evidently data drift analysis for healthy, moderate, or severe scenarios."""
    load_app_state(app)
    reference_data: pd.DataFrame = app.state.reference_data
    feature_names: list[str] = app.state.feature_names

    current_data = simulate_production_data(reference_data, feature_names, scenario)
    report = Report([DataDriftPreset()], include_tests=True)
    snapshot = report.run(current_data=current_data, reference_data=reference_data)

    return parse_evidently_drift_report(
        report_dict=snapshot.dict(),
        reference_data=reference_data,
        current_data=current_data,
        feature_names=feature_names,
        scenario=scenario,
    )

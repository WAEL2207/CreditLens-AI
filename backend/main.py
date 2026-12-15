"""FastAPI backend for CreditLens AI predictions, SHAP explanations, and drift monitoring."""

from __future__ import annotations

import logging
import os
import sys
import threading
from contextlib import asynccontextmanager
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Annotated, Any

import joblib
import numpy as np
import pandas as pd
import shap
from evidently import DataDefinition, Dataset, Report
from evidently.presets import DataDriftPreset
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.schemas import (
    ApplicantInput,
    DriftBatchRequest,
    DriftReportSource,
    DriftScenario,
    DriftSummaryResponse,
    EngineeredFeatures,
    FeatureDrift,
    HealthResponse,
    PredictResponse,
    RiskTier,
    ShapContribution,
)
from ml.train import ENGINEERED_COLUMNS, engineer_features

MODEL_PATH = PROJECT_ROOT / "ml" / "artifacts" / "model.joblib"
REFERENCE_DATA_PATH = PROJECT_ROOT / "ml" / "artifacts" / "reference_data.parquet"
# Optional held-out sample (from the test split) written by newer ml/train.py runs.
HOLDOUT_DATA_PATH = PROJECT_ROOT / "ml" / "artifacts" / "holdout_data.parquet"

DEFAULT_RISK_THRESHOLDS = {"low_max": 0.25, "medium_max": 0.55}

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
# Only this project's Vercel deployments (production and previews), not every *.vercel.app site.
DEFAULT_CORS_ORIGIN_REGEX = r"https://credit-?lens-ai(-[a-z0-9-]+)?\.vercel\.app"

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
DRIFT_CATEGORICAL_COLUMNS = (
    "SEX",
    "EDUCATION",
    "MARRIAGE",
    "PAY_0",
    "PAY_2",
    "PAY_3",
    "PAY_4",
    "PAY_5",
    "PAY_6",
)

logger = logging.getLogger("creditlens")

_STATE_LOCK = threading.Lock()
_DRIFT_CACHE_LOCK = threading.Lock()


def get_cors_settings() -> tuple[list[str], str | None]:
    """Resolve allowed CORS origins from ALLOWED_ORIGINS env var or safe defaults."""
    raw = os.environ.get("ALLOWED_ORIGINS", "").strip()
    if not raw:
        return DEFAULT_CORS_ORIGINS, DEFAULT_CORS_ORIGIN_REGEX
    if raw == "*":
        return ["*"], None
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or DEFAULT_CORS_ORIGINS, None


def check_library_versions(expected: dict[str, str]) -> list[str]:
    """Warn when installed libraries differ from those that trained the model artifact.

    A pickled model loaded under a different LightGBM or scikit-learn release can fail
    to load or silently change scores, so mismatches are logged at startup.
    """
    mismatches: list[str] = []
    for package, trained in (expected or {}).items():
        try:
            installed = version(package)
        except PackageNotFoundError:
            installed = "not installed"
        if installed != trained:
            mismatches.append(f"{package}: trained {trained}, installed {installed}")
    if mismatches:
        logger.warning("Model library version mismatch: %s", "; ".join(mismatches))
    return mismatches


def split_baseline_and_current(
    reference_data: pd.DataFrame, holdout_data: pd.DataFrame | None
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Return (baseline, current_pool) with no rows in common.

    Drift scenarios must compare the baseline against rows it does not contain;
    otherwise the "healthy" scenario compares data with itself and can never drift.
    Prefer the held-out test sample when present, else split the reference in half.
    """
    if holdout_data is not None and len(holdout_data) > 0:
        return reference_data.reset_index(drop=True), holdout_data.reset_index(drop=True)

    shuffled = reference_data.sample(frac=1.0, random_state=7).reset_index(drop=True)
    half = len(shuffled) // 2
    return shuffled.iloc[:half].reset_index(drop=True), shuffled.iloc[half:].reset_index(
        drop=True
    )


def load_app_state(target_app: FastAPI) -> None:
    """Load model bundle, reference dataset, SHAP explainer, and drift cache once."""
    if getattr(target_app.state, "artifacts_loaded", False):
        return

    with _STATE_LOCK:
        if getattr(target_app.state, "artifacts_loaded", False):
            return

        bundle = joblib.load(MODEL_PATH)
        model = bundle["model"]
        feature_names = list(bundle["feature_names"])
        metadata = dict(bundle.get("metadata", {}))
        reference_full = pd.read_parquet(REFERENCE_DATA_PATH)[feature_names]
        holdout_data = (
            pd.read_parquet(HOLDOUT_DATA_PATH)[feature_names]
            if HOLDOUT_DATA_PATH.exists()
            else None
        )
        reference_data, current_pool = split_baseline_and_current(reference_full, holdout_data)
        explainer = shap.TreeExplainer(model)

        target_app.state.model = model
        target_app.state.feature_names = feature_names
        target_app.state.metadata = metadata
        target_app.state.reference_data = reference_data
        target_app.state.current_pool = current_pool
        target_app.state.risk_thresholds = {
            **DEFAULT_RISK_THRESHOLDS,
            **dict(metadata.get("risk_thresholds") or {}),
        }
        target_app.state.explainer = explainer
        target_app.state.drift_cache = {}
        target_app.state.version_mismatches = check_library_versions(
            dict(metadata.get("library_versions") or {})
        )
        target_app.state.artifacts_loaded = True


@asynccontextmanager
async def lifespan(target_app: FastAPI):
    """Initialize ML artifacts on application startup."""
    load_app_state(target_app)
    yield


app = FastAPI(
    title="CreditLens AI API",
    description="Explainable Credit Risk Scoring & Data Drift Monitoring API",
    version="2.0.0",
    lifespan=lifespan,
)

_cors_origins, _cors_origin_regex = get_cors_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_origin_regex=_cors_origin_regex,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def assign_risk_tier(
    probability: float, thresholds: dict[str, float] | None = None
) -> RiskTier:
    """Map default probability to a tier using the model's saved thresholds.

    Defaults: Low (<0.25), Medium (0.25-0.55), High (>0.55).
    """
    limits = {**DEFAULT_RISK_THRESHOLDS, **(thresholds or {})}
    if probability < limits["low_max"]:
        return "Low"
    if probability <= limits["medium_max"]:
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
    current_pool: pd.DataFrame, feature_names: list[str], scenario: DriftScenario
) -> pd.DataFrame:
    """Create a simulated production batch from rows that are not in the drift baseline."""
    engineered_set = set(ENGINEERED_COLUMNS)
    raw_columns = [col for col in feature_names if col not in engineered_set]
    rng = np.random.default_rng(42)

    current = current_pool[raw_columns].reset_index(drop=True).copy()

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
        if "AGE" in current.columns:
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


def run_evidently_drift(
    reference_data: pd.DataFrame,
    current_data: pd.DataFrame,
    feature_names: list[str],
    source: DriftReportSource,
) -> DriftSummaryResponse:
    """Run Evidently DataDriftPreset with explicit schema definition and stable tests."""
    cat_cols = [col for col in feature_names if col in DRIFT_CATEGORICAL_COLUMNS]
    num_cols = [col for col in feature_names if col not in DRIFT_CATEGORICAL_COLUMNS]

    data_def = DataDefinition(
        numerical_columns=num_cols,
        categorical_columns=cat_cols,
    )
    ref_ds = Dataset.from_pandas(reference_data[feature_names], data_definition=data_def)
    curr_ds = Dataset.from_pandas(current_data[feature_names], data_definition=data_def)

    # Jensen-Shannon on discrete/categorical codes avoids chi-square zero-bin division warnings.
    report = Report(
        [DataDriftPreset(cat_method="jensenshannon", num_method="ks")],
        include_tests=True,
    )
    snapshot = report.run(current_data=curr_ds, reference_data=ref_ds)

    return parse_evidently_drift_report(
        report_dict=snapshot.dict(),
        reference_data=reference_data,
        current_data=current_data,
        feature_names=feature_names,
        scenario=source,
    )


def parse_evidently_drift_report(
    report_dict: dict[str, Any],
    reference_data: pd.DataFrame,
    current_data: pd.DataFrame,
    feature_names: list[str],
    scenario: DriftReportSource,
) -> DriftSummaryResponse:
    """Parse an Evidently 0.7.x Report snapshot dict into DriftSummaryResponse."""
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
            drifted_count = round(float(value.get("count", 0)))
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
        cached=False,
        features=ordered_features,
    )


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Return service readiness, loaded feature count, and model validation metrics."""
    load_app_state(app)
    metadata: dict[str, Any] = getattr(app.state, "metadata", {})
    return HealthResponse(
        status="ok",
        model_loaded=True,
        feature_count=len(app.state.feature_names),
        model_version=str(metadata.get("model_version", "2.0.0")),
        metrics=metadata.get("metrics"),
        risk_thresholds=app.state.risk_thresholds,
        fairness_audit=metadata.get("fairness_audit"),
        excluded_features=list(metadata.get("excluded_from_model") or []),
    )


@app.post("/predict", response_model=PredictResponse)
def predict(applicant: ApplicantInput) -> PredictResponse:
    """Predict calibrated default probability and return top-10 SHAP attributions."""
    load_app_state(app)
    model = app.state.model
    feature_names: list[str] = app.state.feature_names
    explainer: shap.TreeExplainer = app.state.explainer

    raw_df = pd.DataFrame([applicant.model_dump()])
    engineered_df = engineer_features(raw_df)
    X_row = engineered_df[feature_names]

    default_probability = float(model.predict_proba(X_row)[0][1])
    risk_tier = assign_risk_tier(default_probability, app.state.risk_thresholds)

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
            MAX_PAY_DELAY=float(row_values["MAX_PAY_DELAY"]),
            DELINQUENT_MONTHS=float(row_values["DELINQUENT_MONTHS"]),
            AVG_UTILIZATION_6M=float(row_values["AVG_UTILIZATION_6M"]),
            BILL_TREND=float(row_values["BILL_TREND"]),
        ),
        shap_contributions=contributions[:10],
    )


@app.get("/drift-summary", response_model=DriftSummaryResponse)
def drift_summary(
    scenario: Annotated[DriftScenario, Query()] = "moderate",
    refresh: Annotated[
        bool, Query(description="Bypass in-memory scenario cache")
    ] = False,
) -> DriftSummaryResponse:
    """Run (or serve cached) Evidently data drift analysis for simulated scenarios."""
    load_app_state(app)
    drift_cache: dict[str, DriftSummaryResponse] = app.state.drift_cache

    if not refresh:
        with _DRIFT_CACHE_LOCK:
            cached = drift_cache.get(scenario)
        if cached is not None:
            return cached.model_copy(update={"cached": True})

    reference_data: pd.DataFrame = app.state.reference_data
    feature_names: list[str] = app.state.feature_names

    current_data = simulate_production_data(app.state.current_pool, feature_names, scenario)
    result = run_evidently_drift(
        reference_data=reference_data,
        current_data=current_data,
        feature_names=feature_names,
        source=scenario,
    )
    with _DRIFT_CACHE_LOCK:
        drift_cache[scenario] = result
    return result


@app.post("/drift-analyze", response_model=DriftSummaryResponse)
def drift_analyze(batch: DriftBatchRequest) -> DriftSummaryResponse:
    """Run live Evidently data drift analysis on a custom production batch."""
    load_app_state(app)
    reference_data: pd.DataFrame = app.state.reference_data
    feature_names: list[str] = app.state.feature_names

    raw_df = pd.DataFrame([record.model_dump() for record in batch.records])
    current_data = engineer_features(raw_df)[feature_names]

    return run_evidently_drift(
        reference_data=reference_data,
        current_data=current_data,
        feature_names=feature_names,
        source="custom",
    )

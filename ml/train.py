"""Training pipeline for CreditLens AI credit default risk model."""

from __future__ import annotations

import argparse
import os
from datetime import datetime, timezone
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
from lightgbm import LGBMClassifier, early_stopping
from sklearn.datasets import fetch_openml
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    classification_report,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, train_test_split

OPENML_TO_UCI_COLUMNS: dict[str, str] = {
    "X1": "LIMIT_BAL",
    "X2": "SEX",
    "X3": "EDUCATION",
    "X4": "MARRIAGE",
    "X5": "AGE",
    "X6": "PAY_0",
    "X7": "PAY_2",
    "X8": "PAY_3",
    "X9": "PAY_4",
    "X10": "PAY_5",
    "X11": "PAY_6",
    "X12": "BILL_AMT1",
    "X13": "BILL_AMT2",
    "X14": "BILL_AMT3",
    "X15": "BILL_AMT4",
    "X16": "BILL_AMT5",
    "X17": "BILL_AMT6",
    "X18": "PAY_AMT1",
    "X19": "PAY_AMT2",
    "X20": "PAY_AMT3",
    "X21": "PAY_AMT4",
    "X22": "PAY_AMT5",
    "X23": "PAY_AMT6",
}

PAY_DELAY_COLUMNS: list[str] = [
    "PAY_0",
    "PAY_2",
    "PAY_3",
    "PAY_4",
    "PAY_5",
    "PAY_6",
]

BILL_COLUMNS: list[str] = [
    "BILL_AMT1",
    "BILL_AMT2",
    "BILL_AMT3",
    "BILL_AMT4",
    "BILL_AMT5",
    "BILL_AMT6",
]

CATEGORICAL_COLUMNS: list[str] = [
    "SEX",
    "EDUCATION",
    "MARRIAGE",
]

# Protected attributes kept out of the model. They stay in the data only so the
# fairness audit can measure outcomes by group. Dropping them cost ~0.001 test AUC.
EXCLUDED_FROM_MODEL: list[str] = ["SEX", "AGE"]

# Features whose increase must never lower predicted risk (LightGBM monotone constraints).
# Repayment codes run -2 (no use), -1 (paid in full), 0 (paid minimum), 1-8 (months late).
MONOTONE_INCREASING: list[str] = [
    "PAY_0",
    "PAY_2",
    "PAY_3",
    "PAY_4",
    "PAY_5",
    "PAY_6",
    "AVG_PAY_DELAY",
    "MAX_PAY_DELAY",
    "DELINQUENT_MONTHS",
]

UCI_CSV_TARGET = "default.payment.next.month"

ENGINEERED_COLUMNS: list[str] = [
    "UTILIZATION_RATIO",
    "AVG_PAY_DELAY",
    "PAY_TO_BILL_RATIO",
    "MAX_PAY_DELAY",
    "DELINQUENT_MONTHS",
    "AVG_UTILIZATION_6M",
    "BILL_TREND",
]


def load_uci_csv(csv_path: str | Path) -> tuple[pd.DataFrame, pd.Series]:
    """Load the UCI "UCI_Credit_Card.csv" export (ID, 23 raw columns, target)."""
    df = pd.read_csv(csv_path)
    df = df.rename(columns={"PAY_1": "PAY_0"})
    y = pd.to_numeric(df.pop(UCI_CSV_TARGET), errors="raise").astype(int)
    y.name = "Y"
    X = df.drop(columns=["ID"], errors="ignore")
    X = X[list(OPENML_TO_UCI_COLUMNS.values())].apply(pd.to_numeric, errors="raise")
    return X, y


def load_and_prepare_data(csv_path: str | Path | None = None) -> tuple[pd.DataFrame, pd.Series]:
    """Load the UCI credit default dataset from a local CSV, or else from OpenML."""
    if csv_path:
        return load_uci_csv(csv_path)

    dataset = fetch_openml(
        "default-of-credit-card-clients", version=1, as_frame=True
    )
    X = dataset.data.copy()
    y = dataset.target.copy()

    # OpenML returns x1..x23 (lowercase) or X1..X23; normalize case-insensitively.
    upper_columns = {col.upper() for col in X.columns}
    if "X1" in upper_columns:
        rename_map = {
            col: OPENML_TO_UCI_COLUMNS[col.upper()]
            for col in X.columns
            if col.upper() in OPENML_TO_UCI_COLUMNS
        }
        X = X.rename(columns=rename_map)

    for col in X.columns:
        X[col] = pd.to_numeric(X[col], errors="raise")

    # Convert categorical/string target ('0', '1') safely into integer labels.
    y = pd.to_numeric(y.astype(str), errors="raise").astype(int)
    y.name = "Y"

    return X, y


def clean_raw_features(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize undocumented UCI categorical codes consistently for train and serve."""
    cleaned = df.copy()
    if "EDUCATION" in cleaned.columns:
        # UCI maps 1=Grad, 2=Uni, 3=HS, 4=Others; normalize undocumented {0, 5, 6} -> 4.
        cleaned["EDUCATION"] = cleaned["EDUCATION"].replace({0: 4, 5: 4, 6: 4}).astype(int)
    if "MARRIAGE" in cleaned.columns:
        # UCI maps 1=Married, 2=Single, 3=Others; normalize undocumented {0} -> 3.
        cleaned["MARRIAGE"] = cleaned["MARRIAGE"].replace({0: 3}).astype(int)
    if "SEX" in cleaned.columns:
        cleaned["SEX"] = cleaned["SEX"].astype(int)
    return cleaned


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Clean raw UCI fields and compute bounded financial domain features."""
    features = clean_raw_features(df)
    limit_denom = features["LIMIT_BAL"].clip(lower=1.0)

    # Current credit utilization, clipped to prevent extreme negative/over-limit outliers.
    features["UTILIZATION_RATIO"] = (features["BILL_AMT1"] / limit_denom).clip(-1.0, 5.0)

    # Repayment delinquency profile across 6 historical cycles.
    pay_matrix = features[PAY_DELAY_COLUMNS]
    features["AVG_PAY_DELAY"] = pay_matrix.mean(axis=1)
    features["MAX_PAY_DELAY"] = pay_matrix.max(axis=1).astype(float)
    features["DELINQUENT_MONTHS"] = (pay_matrix > 0).sum(axis=1).astype(float)

    # Guard PAY_TO_BILL_RATIO against zero/negative statement division explosions.
    bill1 = features["BILL_AMT1"]
    pay1 = features["PAY_AMT1"].clip(lower=0.0)
    safe_ratio = np.where(
        bill1 > 0.0,
        np.clip(pay1 / np.where(bill1 > 0.0, bill1, 1.0), 0.0, 5.0),
        np.where(pay1 > 0.0, 1.0, 0.0),
    )
    features["PAY_TO_BILL_RATIO"] = safe_ratio.astype(float)

    # 6-month average utilization and statement balance trajectory.
    avg_bill_6m = features[BILL_COLUMNS].mean(axis=1)
    features["AVG_UTILIZATION_6M"] = (avg_bill_6m / limit_denom).clip(-1.0, 5.0)
    features["BILL_TREND"] = (
        (features["BILL_AMT1"] - features["BILL_AMT6"]) / limit_denom
    ).clip(-5.0, 5.0)

    return features


def compute_ece(y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 10) -> float:
    """Compute Expected Calibration Error (ECE) across uniform probability bins."""
    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    total = len(y_true)
    for i in range(n_bins):
        low, high = bin_edges[i], bin_edges[i + 1]
        if i == n_bins - 1:
            mask = (y_prob >= low) & (y_prob <= high)
        else:
            mask = (y_prob >= low) & (y_prob < high)
        count = int(mask.sum())
        if count > 0:
            avg_conf = float(y_prob[mask].mean())
            avg_acc = float(y_true[mask].mean())
            ece += (count / total) * abs(avg_conf - avg_acc)
    return float(ece)


def compute_fairness_audit(
    X_test: pd.DataFrame, y_test: pd.Series, y_prob: np.ndarray, threshold: float = 0.35
) -> dict[str, Any]:
    """Compute group positive-rate and recall parity diagnostics across SEX and AGE."""
    y_pred = (y_prob >= threshold).astype(int)
    audit: dict[str, Any] = {"threshold": threshold}

    # Audit by SEX (1=Male, 2=Female)
    sex_groups: dict[str, dict[str, float]] = {}
    for code, label in ((1, "male"), (2, "female")):
        mask = (X_test["SEX"] == code).to_numpy()
        if mask.sum() > 0:
            positives = y_test.to_numpy()[mask] == 1
            recall = (
                float((y_pred[mask][positives] == 1).mean()) if positives.sum() > 0 else 0.0
            )
            sex_groups[label] = {
                "count": int(mask.sum()),
                "mean_predicted_prob": round(float(y_prob[mask].mean()), 4),
                "flagged_rate": round(float(y_pred[mask].mean()), 4),
                "default_recall": round(recall, 4),
            }
    if "male" in sex_groups and "female" in sex_groups and sex_groups["male"]["flagged_rate"] > 0:
        sex_groups["disparate_impact_ratio"] = round(
            sex_groups["female"]["flagged_rate"] / sex_groups["male"]["flagged_rate"], 4
        )
    audit["by_sex"] = sex_groups

    # Audit by AGE bracket (<30, 30-45, >45)
    age_groups: dict[str, dict[str, float]] = {}
    age_series = X_test["AGE"]
    buckets = [
        ("under_30", age_series < 30),
        ("30_to_45", (age_series >= 30) & (age_series <= 45)),
        ("over_45", age_series > 45),
    ]
    for label, cond in buckets:
        mask = cond.to_numpy()
        if mask.sum() > 0:
            age_groups[label] = {
                "count": int(mask.sum()),
                "mean_predicted_prob": round(float(y_prob[mask].mean()), 4),
                "flagged_rate": round(float(y_pred[mask].mean()), 4),
            }
    audit["by_age"] = age_groups
    return audit


REFERENCE_ROWS = 2000
HOLDOUT_ROWS = 2000
RISK_THRESHOLDS = {"low_max": 0.25, "medium_max": 0.55}
TRACKED_PACKAGES = ("lightgbm", "scikit-learn", "shap", "numpy", "pandas")


def library_versions() -> dict[str, str]:
    """Record the versions that produced the artifact, so serving can detect mismatches."""
    found: dict[str, str] = {}
    for package in TRACKED_PACKAGES:
        try:
            found[package] = version(package)
        except PackageNotFoundError:
            continue
    return found


def monotone_constraints_for(feature_names: list[str]) -> list[int]:
    """LightGBM constraint vector: +1 for MONOTONE_INCREASING features, 0 otherwise."""
    increasing = set(MONOTONE_INCREASING)
    return [1 if name in increasing else 0 for name in feature_names]


def build_lgbm_model(
    n_estimators: int = 600, monotone_constraints: list[int] | None = None
) -> LGBMClassifier:
    """Create a well-regularized, naturally calibrated binary LightGBM classifier."""
    extra: dict[str, Any] = {}
    if monotone_constraints is not None:
        extra = {
            "monotone_constraints": monotone_constraints,
            "monotone_constraints_method": "advanced",
        }
    return LGBMClassifier(
        objective="binary",
        n_estimators=n_estimators,
        learning_rate=0.03,
        num_leaves=31,
        max_depth=6,
        min_child_samples=40,
        subsample=0.8,
        subsample_freq=1,
        colsample_bytree=0.8,
        reg_alpha=0.5,
        reg_lambda=1.0,
        random_state=42,
        n_jobs=-1,
        verbose=-1,
        **extra,
    )


def verify_evidently_imports() -> None:
    """Verify required Evidently reporting classes import cleanly."""
    from evidently import DataDefinition, Dataset, Report
    from evidently.presets import DataDriftPreset

    assert all(x is not None for x in (DataDefinition, Dataset, Report, DataDriftPreset))
    print("Evidently imports verified: DataDefinition, Dataset, Report, DataDriftPreset")


def main() -> None:
    """Run CV validation, calibrated LightGBM training, fairness audit, and artifact save."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data-csv",
        default=os.environ.get("CREDITLENS_DATA_CSV"),
        help="Local UCI_Credit_Card.csv; defaults to downloading from OpenML.",
    )
    args = parser.parse_args()

    artifacts_dir = Path(__file__).resolve().parent / "artifacts"
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    X_raw, y = load_and_prepare_data(args.data_csv)
    X = engineer_features(X_raw)
    feature_names = [col for col in X.columns if col not in EXCLUDED_FROM_MODEL]
    model_categoricals = [col for col in CATEGORICAL_COLUMNS if col in feature_names]
    constraints = monotone_constraints_for(feature_names)

    X_train_full, X_test, y_train_full, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    # 5-fold Stratified Cross-Validation on training set to verify stability and optimal trees.
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    oof_probs = np.zeros(len(X_train_full), dtype=float)
    best_iterations: list[int] = []

    for fold_train_idx, fold_val_idx in skf.split(X_train_full, y_train_full):
        X_tr = X_train_full.iloc[fold_train_idx]
        y_tr = y_train_full.iloc[fold_train_idx]
        X_va = X_train_full.iloc[fold_val_idx]
        y_va = y_train_full.iloc[fold_val_idx]

        fold_model = build_lgbm_model(n_estimators=600, monotone_constraints=constraints)
        fold_model.fit(
            X_tr[feature_names],
            y_tr,
            eval_set=[(X_va[feature_names], y_va)],
            categorical_feature=model_categoricals,
            callbacks=[early_stopping(stopping_rounds=40, verbose=False)],
        )
        oof_probs[fold_val_idx] = fold_model.predict_proba(X_va[feature_names])[:, 1]
        best_iterations.append(int(fold_model.best_iteration_ or 200))

    cv_roc_auc = float(roc_auc_score(y_train_full, oof_probs))
    cv_pr_auc = float(average_precision_score(y_train_full, oof_probs))
    cv_brier = float(brier_score_loss(y_train_full, oof_probs))
    optimal_trees = max(100, round(float(np.median(best_iterations))))

    # Train final model on full 80% training split using CV-selected iteration count.
    model = build_lgbm_model(n_estimators=optimal_trees, monotone_constraints=constraints)
    model.fit(X_train_full[feature_names], y_train_full, categorical_feature=model_categoricals)

    y_prob = model.predict_proba(X_test[feature_names])[:, 1]
    y_pred_default = (y_prob >= 0.35).astype(int)

    roc_auc = float(roc_auc_score(y_test, y_prob))
    pr_auc = float(average_precision_score(y_test, y_prob))
    brier = float(brier_score_loss(y_test, y_prob))
    ece = compute_ece(y_test.to_numpy(), y_prob)
    base_rate = float(y_test.mean())
    mean_pred_prob = float(y_prob.mean())
    fairness = compute_fairness_audit(X_test, y_test, y_prob, threshold=0.35)
    # Also audit at the API's tier edges, which is where flagging decisions happen.
    fairness["at_tier_thresholds"] = {
        name: compute_fairness_audit(X_test, y_test, y_prob, threshold=value)
        for name, value in RISK_THRESHOLDS.items()
    }

    # Verify SHAP TreeExplainer compatibility with categorical splits before persisting.
    explainer = shap.TreeExplainer(model)
    _ = explainer.shap_values(X_test[feature_names].iloc[:2])

    print(f"5-Fold CV ROC-AUC:  {cv_roc_auc:.4f} | PR-AUC: {cv_pr_auc:.4f} | Brier: {cv_brier:.4f}")
    print(f"Selected Trees:     {optimal_trees} (per-fold: {best_iterations})")
    print(f"Test ROC-AUC:       {roc_auc:.4f}")
    print(f"Test PR-AUC:        {pr_auc:.4f}")
    print(f"Test Brier Score:   {brier:.4f}")
    print(f"Test Calibration:   ECE={ece:.4f} | Mean Pred={mean_pred_prob:.4f} vs True Rate={base_rate:.4f}")
    print(f"Fairness Audit:     {fairness}")
    print("\nClassification Report (operating threshold = 0.35):")
    print(classification_report(y_test, y_pred_default))

    metadata = {
        "model_version": "2.1.0",
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "feature_count": len(feature_names),
        "categorical_columns": model_categoricals,
        "engineered_columns": ENGINEERED_COLUMNS,
        "excluded_from_model": EXCLUDED_FROM_MODEL,
        "monotone_increasing": MONOTONE_INCREASING,
        "n_estimators": optimal_trees,
        "metrics": {
            "cv_roc_auc": round(cv_roc_auc, 4),
            "cv_pr_auc": round(cv_pr_auc, 4),
            "cv_brier": round(cv_brier, 4),
            "test_roc_auc": round(roc_auc, 4),
            "test_pr_auc": round(pr_auc, 4),
            "test_brier": round(brier, 4),
            "test_ece": round(ece, 4),
            "true_default_rate": round(base_rate, 4),
            "mean_predicted_prob": round(mean_pred_prob, 4),
        },
        "risk_thresholds": dict(RISK_THRESHOLDS),
        "library_versions": library_versions(),
        "fairness_audit": fairness,
    }

    model_bundle = {
        "model": model,
        "feature_names": feature_names,
        "categorical_columns": model_categoricals,
        "metadata": metadata,
    }
    model_path = artifacts_dir / "model.joblib"
    joblib.dump(model_bundle, model_path)
    print(f"Saved model artifact to {model_path}")

    # Drift baseline comes from the training split; the "current" pool for simulated
    # scenarios comes from the test split, so the two never share rows.
    X_ref, _ = train_test_split(
        X_train_full, train_size=REFERENCE_ROWS, stratify=y_train_full, random_state=42
    )
    X_ref = X_ref[feature_names].reset_index(drop=True)
    reference_path = artifacts_dir / "reference_data.parquet"
    X_ref.to_parquet(reference_path, index=False)
    print(f"Saved reference data ({len(X_ref)} rows) to {reference_path}")

    X_hold, _ = train_test_split(
        X_test, train_size=HOLDOUT_ROWS, stratify=y_test, random_state=42
    )
    X_hold = X_hold[feature_names].reset_index(drop=True)
    holdout_path = artifacts_dir / "holdout_data.parquet"
    X_hold.to_parquet(holdout_path, index=False)
    print(f"Saved held-out drift sample ({len(X_hold)} rows) to {holdout_path}")

    verify_evidently_imports()


if __name__ == "__main__":
    main()

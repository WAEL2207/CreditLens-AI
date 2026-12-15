"""Training pipeline for CreditLens AI credit default risk model."""

from pathlib import Path

import joblib
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.datasets import fetch_openml
from sklearn.metrics import (
    average_precision_score,
    classification_report,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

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


def load_and_prepare_data() -> tuple[pd.DataFrame, pd.Series]:
    """Fetch the UCI credit default dataset from OpenML and prepare features."""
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


def engineer_features(df: pd.DataFrame) -> pd.DataFrame:
    """Create financial domain ratio features for credit risk modeling."""
    features = df.copy()
    features["UTILIZATION_RATIO"] = features["BILL_AMT1"] / (
        features["LIMIT_BAL"] + 1.0
    )
    features["AVG_PAY_DELAY"] = features[PAY_DELAY_COLUMNS].mean(axis=1)
    features["PAY_TO_BILL_RATIO"] = features["PAY_AMT1"] / (
        features["BILL_AMT1"].abs() + 1.0
    )
    return features


def verify_evidently_imports() -> None:
    """Verify required Evidently reporting classes import cleanly."""
    from evidently import Report
    from evidently.presets import DataDriftPreset

    assert Report is not None and DataDriftPreset is not None
    print("Evidently imports verified: Report, DataDriftPreset")


def main() -> None:
    """Run training, evaluation, artifact persistence, and import verification."""
    artifacts_dir = Path(__file__).resolve().parent / "artifacts"
    artifacts_dir.mkdir(parents=True, exist_ok=True)

    X_raw, y = load_and_prepare_data()
    X = engineer_features(X_raw)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, stratify=y, random_state=42
    )

    model = LGBMClassifier(
        n_estimators=200,
        learning_rate=0.05,
        class_weight="balanced",
        random_state=42,
    )
    model.fit(X_train, y_train)

    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = model.predict(X_test)

    roc_auc = roc_auc_score(y_test, y_prob)
    pr_auc = average_precision_score(y_test, y_prob)

    print(f"Test ROC-AUC: {roc_auc:.4f}")
    print(f"Test PR-AUC:  {pr_auc:.4f}")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred))

    model_bundle = {
        "model": model,
        "feature_names": list(X_train.columns),
    }
    model_path = artifacts_dir / "model.joblib"
    joblib.dump(model_bundle, model_path)
    print(f"Saved model artifact to {model_path}")

    X_ref, _ = train_test_split(
        X_train, train_size=1000, stratify=y_train, random_state=42
    )
    X_ref = X_ref[list(X_train.columns)].reset_index(drop=True)
    reference_path = artifacts_dir / "reference_data.parquet"
    X_ref.to_parquet(reference_path, index=False)
    print(f"Saved reference data ({len(X_ref)} rows) to {reference_path}")

    verify_evidently_imports()


if __name__ == "__main__":
    main()

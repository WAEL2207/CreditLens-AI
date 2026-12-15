"""Pydantic schemas for the CreditLens AI FastAPI backend."""

from typing import Any, Literal

from pydantic import BaseModel, Field

RiskTier = Literal["Low", "Medium", "High"]
ContributionDirection = Literal["increases_risk", "decreases_risk"]
DriftScenario = Literal["healthy", "moderate", "severe"]
DriftReportSource = Literal["healthy", "moderate", "severe", "custom"]


class ApplicantInput(BaseModel):
    """Raw UCI credit card borrower profile with domain-validated defaults."""

    LIMIT_BAL: float = Field(default=120000, gt=0, le=5_000_000)
    SEX: Literal[1, 2] = Field(default=2, description="1=Male, 2=Female")
    EDUCATION: int = Field(
        default=2,
        ge=0,
        le=6,
        description="1=Graduate, 2=University, 3=High School, 4=Others (0/5/6 normalized to 4)",
    )
    MARRIAGE: int = Field(
        default=1,
        ge=0,
        le=3,
        description="1=Married, 2=Single, 3=Others (0 normalized to 3)",
    )
    AGE: int = Field(default=32, ge=18, le=120)
    PAY_0: int = Field(default=0, ge=-2, le=8)
    PAY_2: int = Field(default=0, ge=-2, le=8)
    PAY_3: int = Field(default=0, ge=-2, le=8)
    PAY_4: int = Field(default=0, ge=-2, le=8)
    PAY_5: int = Field(default=0, ge=-2, le=8)
    PAY_6: int = Field(default=0, ge=-2, le=8)
    BILL_AMT1: float = Field(default=45000, ge=-500_000, le=5_000_000)
    BILL_AMT2: float = Field(default=42000, ge=-500_000, le=5_000_000)
    BILL_AMT3: float = Field(default=40000, ge=-500_000, le=5_000_000)
    BILL_AMT4: float = Field(default=38000, ge=-500_000, le=5_000_000)
    BILL_AMT5: float = Field(default=35000, ge=-500_000, le=5_000_000)
    BILL_AMT6: float = Field(default=32000, ge=-500_000, le=5_000_000)
    PAY_AMT1: float = Field(default=3000, ge=0, le=5_000_000)
    PAY_AMT2: float = Field(default=3000, ge=0, le=5_000_000)
    PAY_AMT3: float = Field(default=2500, ge=0, le=5_000_000)
    PAY_AMT4: float = Field(default=2500, ge=0, le=5_000_000)
    PAY_AMT5: float = Field(default=2000, ge=0, le=5_000_000)
    PAY_AMT6: float = Field(default=2000, ge=0, le=5_000_000)


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    model_loaded: bool
    feature_count: int
    model_version: str = "2.0.0"
    metrics: dict[str, Any] | None = None
    risk_thresholds: dict[str, float] | None = None
    fairness_audit: dict[str, Any] | None = None
    excluded_features: list[str] = Field(
        default_factory=list,
        description="Inputs the API accepts but the model ignores (kept for fairness audits).",
    )


class EngineeredFeatures(BaseModel):
    """Derived financial domain features computed for inference."""

    UTILIZATION_RATIO: float
    AVG_PAY_DELAY: float
    PAY_TO_BILL_RATIO: float
    MAX_PAY_DELAY: float
    DELINQUENT_MONTHS: float
    AVG_UTILIZATION_6M: float
    BILL_TREND: float


class ShapContribution(BaseModel):
    """Single feature attribution item from SHAP TreeExplainer."""

    feature: str
    value: float
    shap_value: float
    direction: ContributionDirection


class PredictResponse(BaseModel):
    """Prediction, risk tier, and local SHAP explanation response."""

    default_probability: float
    risk_tier: RiskTier
    base_value: float
    engineered_features: EngineeredFeatures
    shap_contributions: list[ShapContribution]


class FeatureDrift(BaseModel):
    """Per-feature data drift summary parsed from Evidently."""

    feature: str
    drift_detected: bool
    drift_score: float
    stattest_name: str
    ref_mean: float
    curr_mean: float


class DriftSummaryResponse(BaseModel):
    """Dataset-level and per-feature Evidently drift report summary."""

    scenario: DriftReportSource
    dataset_drift_detected: bool
    drifted_features_count: int
    total_features: int
    drift_share: float
    cached: bool = False
    features: list[FeatureDrift]


class DriftBatchRequest(BaseModel):
    """Custom production batch payload for live Evidently drift analysis."""

    records: list[ApplicantInput] = Field(min_length=20, max_length=5000)

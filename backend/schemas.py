"""Pydantic schemas for the CreditLens AI FastAPI backend."""

from typing import Literal

from pydantic import BaseModel, Field

RiskTier = Literal["Low", "Medium", "High"]
ContributionDirection = Literal["increases_risk", "decreases_risk"]
DriftScenario = Literal["healthy", "moderate", "severe"]


class ApplicantInput(BaseModel):
    """Raw UCI credit card borrower profile with sensible defaults."""

    LIMIT_BAL: float = Field(default=120000, gt=0)
    SEX: int = Field(default=2)
    EDUCATION: int = Field(default=2)
    MARRIAGE: int = Field(default=1)
    AGE: int = Field(default=32, ge=18, le=120)
    PAY_0: int = Field(default=0)
    PAY_2: int = Field(default=0)
    PAY_3: int = Field(default=0)
    PAY_4: int = Field(default=0)
    PAY_5: int = Field(default=0)
    PAY_6: int = Field(default=0)
    BILL_AMT1: float = Field(default=45000)
    BILL_AMT2: float = Field(default=42000)
    BILL_AMT3: float = Field(default=40000)
    BILL_AMT4: float = Field(default=38000)
    BILL_AMT5: float = Field(default=35000)
    BILL_AMT6: float = Field(default=32000)
    PAY_AMT1: float = Field(default=3000, ge=0)
    PAY_AMT2: float = Field(default=3000, ge=0)
    PAY_AMT3: float = Field(default=2500, ge=0)
    PAY_AMT4: float = Field(default=2500, ge=0)
    PAY_AMT5: float = Field(default=2000, ge=0)
    PAY_AMT6: float = Field(default=2000, ge=0)


class HealthResponse(BaseModel):
    """Health check response payload."""

    status: str
    model_loaded: bool
    feature_count: int


class EngineeredFeatures(BaseModel):
    """Derived financial domain ratios computed for inference."""

    UTILIZATION_RATIO: float
    AVG_PAY_DELAY: float
    PAY_TO_BILL_RATIO: float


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

    scenario: DriftScenario
    dataset_drift_detected: bool
    drifted_features_count: int
    total_features: int
    drift_share: float
    features: list[FeatureDrift]

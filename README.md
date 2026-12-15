---
title: CreditLens AI
emoji: 🔍
colorFrom: blue
colorTo: indigo
sdk: gradio
app_file: app.py
pinned: false
---

# CreditLens AI

**Explainable Credit Risk Scoring & Production Data Drift Monitoring Platform**

CreditLens AI is an end-to-end MLOps and Risk Intelligence application built on the UCI *Default of Credit Card Clients* dataset (30,000 borrowers). It pairs a **LightGBM** credit default classifier and domain-engineered financial ratios with real-time **SHAP** local explainability, **Evidently** statistical drift monitoring, a **FastAPI** serving layer, and an interactive **React + Tailwind + Recharts** underwriting dashboard.

---

## System Architecture

```text
+-----------------------------------+       +----------------------------------------+
|       UCI OpenML Dataset          |       |      ML Training Pipeline (ml/)        |
|  default-of-credit-card-clients   | ----> |  - Case-insensitive X1..X23 -> UCI     |
|     (30,000 rows, 23 raw cols)    |       |  - 3 Domain Ratios (26 total features) |
+-----------------------------------+       |  - 80/20 Stratified LightGBM Training  |
                                            +-------------------+--------------------+
                                                                |
                                       Saves model.joblib & 1,000-row reference_data.parquet
                                                                v
+-----------------------------------+       +----------------------------------------+
|     React + Vite Dashboard        | <---> |         FastAPI Backend (backend/)     |
|  - Tab 1: Risk Score + Presets    | HTTP  |  - GET  /health                        |
|  - Top-10 SHAP BarChart (Recharts)| JSON  |  - POST /predict  (LightGBM + SHAP)    |
|  - Tab 2: Drift Monitor (Evidently|       |  - GET  /drift-summary?scenario=...    |
+-----------------------------------+       +----------------------------------------+
```

---

## Model Validation Metrics & Feature Engineering

Trained via `ml/train.py` (`LGBMClassifier(n_estimators=200, learning_rate=0.05, class_weight="balanced", random_state=42)`) on an 80/20 stratified split (24,000 train / 6,000 test):

| Metric | Score | Notes |
| --- | --- | --- |
| **Test ROC-AUC** | `0.7806` | Discriminative ranking across default vs. non-default borrowers |
| **Test PR-AUC** | `0.5571` | Precision-Recall AUC under ~22.1% positive default rate |
| **Default Recall (Class 1)** | `0.62` | High recall prioritized via `class_weight="balanced"` (F1: `0.53`) |
| **Overall Test Accuracy** | `0.76` | Evaluated across 6,000 held-out test records |

### Engineered Financial Ratios (26 Total Features)
1. `UTILIZATION_RATIO = BILL_AMT1 / (LIMIT_BAL + 1.0)`
2. `AVG_PAY_DELAY` = row-wise mean of `['PAY_0', 'PAY_2', 'PAY_3', 'PAY_4', 'PAY_5', 'PAY_6']`
3. `PAY_TO_BILL_RATIO = PAY_AMT1 / (BILL_AMT1.abs() + 1.0)`

---

## API Reference

### `GET /health`
Returns service readiness and loaded model metadata.
```json
{
  "status": "ok",
  "model_loaded": true,
  "feature_count": 26
}
```

### `POST /predict`
Accepts full or partial JSON payloads (`ApplicantInput` defaults fill omitted fields), runs domain feature engineering, predicts default probability (`Low` `< 0.35`, `Medium` `0.35–0.65`, `High` `> 0.65`), and computes top-10 local `shap.TreeExplainer` contributions sorted by `abs(shap_value)` descending.

**Sample Request (Partial Update):**
```json
{
  "LIMIT_BAL": 50000,
  "AGE": 24,
  "PAY_0": 2,
  "PAY_2": 2,
  "BILL_AMT1": 48500,
  "PAY_AMT1": 500
}
```

**Response Fields:**
- `default_probability` (`float`)
- `risk_tier` (`"Low" | "Medium" | "High"`)
- `base_value` (`float`, SHAP baseline expected log-odds)
- `engineered_features` (`UTILIZATION_RATIO`, `AVG_PAY_DELAY`, `PAY_TO_BILL_RATIO`)
- `shap_contributions` (top 10 items with `feature`, `value`, `shap_value`, `direction`: `"increases_risk"` or `"decreases_risk"`)

### `GET /drift-summary?scenario=moderate`
Simulates a production batch (`scenario`: `"healthy"`, `"moderate"`, or `"severe"`, `random_state=42`) and evaluates it against `ml/artifacts/reference_data.parquet` using `evidently==0.7.23` (`Report([DataDriftPreset()], include_tests=True)`).

**Response Fields:**
- `scenario`, `dataset_drift_detected` (`bool`), `drifted_features_count`, `total_features`, `drift_share`
- `features`: list of per-feature `feature`, `drift_detected`, `drift_score`, `stattest_name`, `ref_mean`, `curr_mean`

---

## Local Development Setup

### Prerequisites
- Python `3.12+`
- Node.js `20+` and `npm`

### 1. Retrain Artifacts (Optional — pre-generated in `ml/artifacts/`)
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe ml\train.py
```

### 2. Start the FastAPI Backend
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
Verify endpoints via TestClient:
```powershell
.\.venv\Scripts\python.exe backend\test_api.py
```
Interactive API docs are available at `http://127.0.0.1:8000/docs`.

### 3. Start the React Frontend
```powershell
cd frontend
npm install
npm run dev
```
By default, `frontend/src/api.js` connects to `http://127.0.0.1:8000`. To target a deployed API, set `VITE_API_URL` before running or building:
```powershell
$env:VITE_API_URL="https://your-api-domain.example.com"
npm run build
```

---

## Repository Structure

```text
CreditLens AI/
├── ml/
│   ├── train.py
│   └── artifacts/
│       ├── model.joblib
│       └── reference_data.parquet
├── backend/
│   ├── main.py
│   ├── schemas.py
│   └── test_api.py
├── frontend/
│   ├── src/
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── .gitignore
├── requirements.txt
└── README.md
```

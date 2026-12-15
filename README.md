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

CreditLens AI is an end-to-end MLOps and Risk Intelligence application built on the UCI *Default of Credit Card Clients* dataset (30,000 borrowers). It pairs a calibrated **LightGBM** credit default classifier and domain-engineered behavioral ratios with real-time **SHAP** local explainability, **Evidently** statistical drift monitoring, a **FastAPI** serving layer, and an interactive **React + Tailwind + Recharts** underwriting dashboard.

---

## System Architecture

```text
+-----------------------------------+       +----------------------------------------+
|       UCI OpenML Dataset          |       |      ML Training Pipeline (ml/)        |
|  default-of-credit-card-clients   | ----> |  - Case-insensitive X1..X23 -> UCI     |
|     (30,000 rows, 23 raw cols)    |       |  - UCI categorical cleaning + 7 ratios |
+-----------------------------------+       |  - 5-Fold Stratified CV LightGBM (28f) |
                                            +-------------------+--------------------+
                                                                |
                                       Saves model.joblib, reference_data + holdout_data.parquet
                                                                v
+-----------------------------------+       +----------------------------------------+
|     React + Vite Dashboard        | <---> |         FastAPI Backend (backend/)     |
|  - Assess: guided form, live score| HTTP  |  - GET  /health (readiness + metrics)  |
|    gauge, plain-language reasons  | JSON  |  - POST /predict  (LightGBM + SHAP)    |
|  - Drift: scenarios + CSV upload  |       |  - GET  /drift-summary (cached)        |
|  - About: metrics, fairness, terms|       |  - POST /drift-analyze (custom batch)  |
+-----------------------------------+       +----------------------------------------+
```

---

## Model Validation Metrics & Feature Engineering

Trained via `ml/train.py` using 5-fold stratified cross-validation with early stopping (`objective="binary"`, native LightGBM categorical handling for `EDUCATION` and `MARRIAGE`, monotone constraints so later repayment never lowers risk, regularized depth/leaf constraints, and naturally calibrated probabilities). It uses an 80/20 stratified split (24,000 train / 6,000 test). `SEX` and `AGE` are excluded from the model and used only for the fairness audit:

| Metric | Score | Notes |
| --- | --- | --- |
| **5-Fold CV ROC-AUC** | `0.7874` | Out-of-fold discrimination (`PR-AUC: 0.5614`, `Brier: 0.1332`) |
| **Test ROC-AUC** | `0.7814` | Held-out 6,000-borrower discriminative ranking |
| **Test PR-AUC** | `0.5574` | Precision-Recall AUC under ~22.1% positive default rate |
| **Test Brier Score** | `0.1347` | Proper scoring rule measuring probability accuracy |
| **Calibration (ECE)** | `0.0105` | Mean predicted probability `22.17%` vs true default rate `22.12%` |
| **Overall Test Accuracy** | `0.81` | Evaluated at operating threshold `0.35` (`Recall: 0.48`, `Precision: 0.57`) |
| **Fairness Audit (`SEX`)** | `0.8632` | Female/Male flagged-rate disparate impact ratio at 0.35 (0.907 at 0.25, 0.929 at 0.55; > 0.80 four-fifths rule) |

### Engineered Financial Features (28 Model Features: 21 raw + 7 engineered)
Raw UCI codes are normalized consistently across training and serving (`EDUCATION ∈ {0,5,6} -> 4`, `MARRIAGE = 0 -> 3`), followed by 7 bounded domain features:
1. `UTILIZATION_RATIO` = `clip(BILL_AMT1 / max(LIMIT_BAL, 1), -1, 5)`
2. `AVG_PAY_DELAY` = row-wise mean of `['PAY_0', 'PAY_2', 'PAY_3', 'PAY_4', 'PAY_5', 'PAY_6']`
3. `MAX_PAY_DELAY` = row-wise max across the 6 repayment status cycles
4. `DELINQUENT_MONTHS` = count of cycles with repayment delay `> 0`
5. `PAY_TO_BILL_RATIO` = zero-bill guarded `clip(PAY_AMT1 / BILL_AMT1, 0, 5)` when `BILL_AMT1 > 0` (`1.0` if prepayment on zero bill, `0.0` otherwise)
6. `AVG_UTILIZATION_6M` = 6-month mean statement balance divided by `LIMIT_BAL`
7. `BILL_TREND` = `(BILL_AMT1 - BILL_AMT6) / max(LIMIT_BAL, 1)`

---

## API Reference

### `GET /health`
Returns service readiness, loaded feature count (`28`), model version, and validation metrics.
```json
{
  "status": "ok",
  "model_loaded": true,
  "feature_count": 28,
  "model_version": "2.0.0",
  "metrics": {
    "test_roc_auc": 0.7814,
    "test_ece": 0.0105
  }
}
```

### `POST /predict`
Accepts full or partial JSON payloads (`ApplicantInput` strictly validates domain bounds and fills omitted fields with defaults), runs feature engineering, predicts calibrated default probability (`Low < 0.25`, `Medium 0.25–0.55`, `High > 0.55`), and computes top-10 local `shap.TreeExplainer` contributions sorted by `abs(shap_value)` descending.

### `GET /drift-summary?scenario=moderate&refresh=false`
Evaluates simulated production batches (`healthy`, `moderate`, or `severe`) against `ml/artifacts/reference_data.parquet` using `evidently>=0.7.23` with explicit `DataDefinition` (`ks` for numerical features, `jensenshannon` for categorical/discrete features). Responses are cached in memory per scenario (`refresh=true` bypasses cache).

### `POST /drift-analyze`
Accepts a custom production batch (`{"records": [...]}` with `20–5000` `ApplicantInput` items) and runs live Evidently drift analysis against the reference baseline.

---

## Local Development Setup

### Prerequisites
- Python `3.12+`
- Node.js `20+` and `npm`

### 1. Install Dependencies & Retrain (Optional — pre-generated in `ml/artifacts/`)
```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe ml\train.py
# or, with a local copy of UCI_Credit_Card.csv instead of downloading from OpenML:
.\.venv\Scripts\python.exe ml\train.py --data-csv path\to\UCI_Credit_Card.csv
```

### 2. Start the FastAPI Backend
```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
Optional CORS configuration (defaults to localhost dev ports + `https://*.vercel.app`):
```powershell
$env:ALLOWED_ORIGINS="https://your-frontend.example.com,http://localhost:5173"
```
Run verification tests:
```powershell
.\.venv\Scripts\python.exe backend\test_api.py
# Or with pytest (when installed via requirements-dev.txt):
.\.venv\Scripts\python.exe -m pytest -v backend\test_api.py
```
Interactive API docs are available at `http://127.0.0.1:8000/docs`.

### 3. Start the React Frontend
```powershell
cd frontend
npm install
npm run dev
```
Set `VITE_API_URL` before running or building to target a deployed backend:
```powershell
$env:VITE_API_URL="https://your-api-domain.example.com"
npm run build
```

### 4. Deployment Targets
- **Docker (API only):** Uses lean `requirements-api.txt` (excludes Gradio/Matplotlib), runs as non-root `appuser`, and includes a `/health` container `HEALTHCHECK`.
- **Hugging Face Spaces:** `app.py` mounts the Gradio landing page directly onto FastAPI via `gr.mount_gradio_app(fastapi_app, demo, path="/", ssr_mode=False)`.
- **Vercel (Frontend):** `frontend/vercel.json` handles SPA rewrites.

---

## Repository Structure

```text
CreditLens AI/
├── .github/
│   └── workflows/
│       └── ci.yml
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
│   │   ├── components/
│   │   │   ├── AboutTab.jsx         # model metrics, fairness notes, glossary
│   │   │   ├── ApplicantForm.jsx    # guided 3-step client form
│   │   │   ├── DriftMonitorTab.jsx  # scenarios + CSV batch upload
│   │   │   ├── Header.jsx
│   │   │   ├── NumberField.jsx
│   │   │   ├── RiskGauge.jsx
│   │   │   ├── RiskResult.jsx       # score, decision, reasons, indicators
│   │   │   ├── RiskScoringTab.jsx
│   │   │   ├── ShapChart.jsx
│   │   │   └── ui.jsx               # shared cards, tooltips, alerts
│   │   ├── lib/
│   │   │   ├── applicant.js         # form sanitizing helpers
│   │   │   └── csv.js               # CSV parsing + template download
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── constants.js
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── vercel.json
│   └── vite.config.js
├── app.py
├── Dockerfile
├── packages.txt
├── requirements.txt
├── requirements-api.txt
├── requirements-dev.txt
├── .dockerignore
├── .gitignore
└── README.md
```

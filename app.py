"""Hugging Face Spaces Gradio entrypoint wrapping the CreditLens AI FastAPI backend."""

import os

import gradio as gr
import uvicorn

from backend.main import app as fastapi_app

with gr.Blocks(title="CreditLens AI API") as demo:
    gr.Markdown(
        """
# CreditLens AI — Explainable Credit Risk & Data Drift API

FastAPI backend is live and serving LightGBM credit risk scoring, SHAP local explainability, and Evidently data drift monitoring.

### Active API Routes
- `GET /health` — Model readiness status and loaded feature count (`26` features)
- `POST /predict` — Default probability, risk tier (`Low` / `Medium` / `High`), engineered ratios, and top-10 local SHAP attributions
- `GET /drift-summary?scenario=healthy|moderate|severe` — Evidently `DataDriftPreset` summary comparing simulated production batches against the 1,000-row training baseline
- `GET /docs` — Interactive Swagger / OpenAPI documentation
"""
    )

app = gr.mount_gradio_app(fastapi_app, demo, path="/")

if __name__ == "__main__":
    host = os.environ.get("GRADIO_SERVER_NAME", "0.0.0.0")
    port = int(os.environ.get("GRADIO_SERVER_PORT") or os.environ.get("PORT") or 7860)
    print(f"Starting CreditLens AI server on {host}:{port}")
    uvicorn.run(app, host=host, port=port)

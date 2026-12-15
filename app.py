"""Hugging Face Spaces entrypoint mounting Gradio onto the FastAPI application."""

from __future__ import annotations

import os

import gradio as gr
import uvicorn

from backend.main import app as fastapi_app, load_app_state


def build_gradio_blocks() -> gr.Blocks:
    """Create a lightweight Gradio landing page documenting the live FastAPI routes."""
    with gr.Blocks(title="CreditLens AI API") as blocks:
        gr.Markdown(
            """
# CreditLens AI — Explainable Credit Risk & Data Drift API

FastAPI backend is live and serving calibrated **LightGBM** credit risk scoring, **SHAP** local explainability, and **Evidently** production data drift monitoring.

### Active API Routes
- `GET /health` — Readiness status, feature count (`30` features), and validation metrics
- `POST /predict` — Calibrated default probability, risk tier (`Low` / `Medium` / `High`), engineered financial ratios, and top-10 local SHAP attributions
- `GET /drift-summary?scenario=healthy|moderate|severe` — Cached Evidently `DataDriftPreset` summary against the 1,000-row stratified baseline
- `POST /drift-analyze` — Live Evidently drift analysis for custom production batches (20–5,000 records)
- `GET /docs` — Interactive Swagger / OpenAPI documentation
"""
        )
    return blocks


demo = build_gradio_blocks()

# Mount Gradio cleanly onto the existing FastAPI app (no runtime thread polling or middleware mutation).
app = gr.mount_gradio_app(fastapi_app, demo, path="/", ssr_mode=False)


def start_server() -> None:
    """Preload ML artifacts and serve the unified FastAPI + Gradio app via Uvicorn."""
    load_app_state(app)
    port = int(os.environ.get("GRADIO_SERVER_PORT") or os.environ.get("PORT") or 7860)
    uvicorn.run(app, host="0.0.0.0", port=port)


if __name__ == "__main__":
    start_server()

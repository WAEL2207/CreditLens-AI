"""Hugging Face Spaces entrypoint mounting Gradio onto the FastAPI application."""

from __future__ import annotations

import inspect
import os

import gradio as gr
import uvicorn

from backend.main import app as fastapi_app
from backend.main import load_app_state

try:
    import spaces

    _gpu_decorator = spaces.GPU
    _ZEROGPU_AVAILABLE = True
except ImportError:
    _ZEROGPU_AVAILABLE = False

    def _gpu_decorator(fn):
        return fn


@_gpu_decorator
def run_runtime_check() -> str:
    """Optional ZeroGPU-compatible health check callback for HF Spaces."""
    mode = "ZeroGPU registered" if _ZEROGPU_AVAILABLE else "CPU runtime"
    return f"CreditLens AI v2.0.0 ready ({mode}, FastAPI LightGBM + SHAP active)."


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
- `GET /drift-summary?scenario=healthy|moderate|severe` — Cached Evidently `DataDriftPreset` summary: simulated batches from held-out rows vs the training baseline
- `POST /drift-analyze` — Live Evidently drift analysis for custom production batches (20–5,000 records)
- `GET /docs` — Interactive Swagger / OpenAPI documentation
"""
        )
        check_btn = gr.Button("Verify Runtime")
        check_output = gr.Textbox(label="Runtime Status")
        check_btn.click(fn=run_runtime_check, outputs=check_output)
    return blocks


demo = build_gradio_blocks()

_mount_kwargs: dict[str, object] = {}
if "ssr_mode" in inspect.signature(gr.mount_gradio_app).parameters:
    _mount_kwargs["ssr_mode"] = False

# Mount Gradio cleanly onto the existing FastAPI app (no thread polling or middleware mutation).
app = gr.mount_gradio_app(fastapi_app, demo, path="/", **_mount_kwargs)


def start_server() -> None:
    """Preload ML artifacts and serve the unified FastAPI + Gradio app via Uvicorn."""
    load_app_state(app)
    port = int(os.environ.get("GRADIO_SERVER_PORT") or os.environ.get("PORT") or 7860)
    uvicorn.run(app, host="0.0.0.0", port=port)


if __name__ == "__main__":
    start_server()

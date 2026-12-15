"""Hugging Face Spaces Gradio entrypoint serving UI status and FastAPI routes."""

import os
import time

from fastapi.middleware.cors import CORSMiddleware
import gradio as gr

from backend.main import app as fastapi_app, load_app_state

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


def start_server(block: bool = True) -> None:
    """Initialize ML artifacts, launch Gradio without SSR proxy, and mount FastAPI routes."""
    load_app_state(fastapi_app)

    server_port = int(os.environ.get("GRADIO_SERVER_PORT") or 7860)
    demo.launch(
        server_name="0.0.0.0",
        server_port=server_port,
        ssr_mode=False,
        share=False,
        prevent_thread_lock=True,
    )

    demo.app.include_router(fastapi_app.router)

    # Reset and rebuild middleware stack so CORSMiddleware wraps Gradio's routes outermost.
    if not any(mw.cls is CORSMiddleware for mw in demo.app.user_middleware):
        demo.app.middleware_stack = None
        demo.app.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_methods=["*"],
            allow_headers=["*"],
        )
        demo.app.middleware_stack = demo.app.build_middleware_stack()

    if block:
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            demo.close()


if __name__ == "__main__":
    start_server(block=True)

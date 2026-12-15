"""Hugging Face Spaces Gradio entrypoint serving UI status and FastAPI routes."""

import os

from fastapi.middleware.cors import CORSMiddleware
import gradio as gr
from gradio.routes import App

from backend.main import app as fastapi_app, load_app_state


class CorsGradioApp(App):
    """Gradio FastAPI wrapper keeping CORSMiddleware outermost for cross-origin APIs."""

    def build_middleware_stack(self):
        cors_middlewares = [
            mw for mw in self.user_middleware if mw.cls is CORSMiddleware
        ]
        other_middlewares = [
            mw for mw in self.user_middleware if mw.cls is not CORSMiddleware
        ]
        self.user_middleware = cors_middlewares + other_middlewares
        return super().build_middleware_stack()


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
    """Initialize ML artifacts, mount FastAPI routes + CORS, and launch Gradio."""
    load_app_state(fastapi_app)

    gradio_app = CorsGradioApp()
    gradio_app.include_router(fastapi_app.router)
    gradio_app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    server_name = os.environ.get("GRADIO_SERVER_NAME", "0.0.0.0")
    demo.launch(
        server_name=server_name,
        share=False,
        prevent_thread_lock=True,
        _app=gradio_app,
    )

    if block:
        demo.block_thread()


if __name__ == "__main__":
    start_server(block=True)

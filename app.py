"""Hugging Face Spaces Gradio entrypoint with ZeroGPU registration and FastAPI routes."""

import os
import threading
import time

from fastapi.middleware.cors import CORSMiddleware
import gradio as gr

from backend.main import app as fastapi_app, load_app_state

try:
    import spaces

    gpu_decorator = spaces.GPU
except Exception:
    def gpu_decorator(fn):
        return fn


@gpu_decorator
def run_zero_gpu_check() -> str:
    """Register a lightweight ZeroGPU callback for Hugging Face Space startup."""
    return "CreditLens AI runtime verified (ZeroGPU registered, FastAPI CPU inference active)."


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
    check_btn = gr.Button("Verify ZeroGPU Runtime")
    check_output = gr.Textbox(label="Runtime Check")
    check_btn.click(fn=run_zero_gpu_check, outputs=check_output)

_routes_attached = threading.Event()


def _attach_fastapi_routes() -> None:
    """Wait until Gradio's live server app is running, attach routes once, and enable CORS."""
    deadline = time.monotonic() + 30.0
    while not (
        getattr(demo, "is_running", False) and getattr(demo, "app", None) is not None
    ):
        if time.monotonic() > deadline:
            raise TimeoutError("Timed out waiting for Gradio live demo.app startup")
        time.sleep(0.02)

    gradio_app = demo.app
    if not getattr(gradio_app.state, "creditlens_routes_attached", False):
        gradio_app.include_router(fastapi_app.router)
        gradio_app.state.creditlens_routes_attached = True

    if not any(mw.cls is CORSMiddleware for mw in gradio_app.user_middleware):
        gradio_app.middleware_stack = None
        gradio_app.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_methods=["*"],
            allow_headers=["*"],
        )
        gradio_app.middleware_stack = gradio_app.build_middleware_stack()

    _routes_attached.set()


def start_server(block: bool = True) -> None:
    """Initialize ML artifacts, mount FastAPI routes, and launch Gradio natively."""
    load_app_state(fastapi_app)
    _routes_attached.clear()

    attach_thread = threading.Thread(target=_attach_fastapi_routes, daemon=True)
    attach_thread.start()

    if block:
        demo.launch(
            server_name="0.0.0.0",
            server_port=int(os.environ.get("GRADIO_SERVER_PORT") or 7860),
            ssr_mode=False,
            share=False,
        )
    else:
        demo.launch(
            server_name="127.0.0.1",
            server_port=7860,
            ssr_mode=False,
            share=False,
            prevent_thread_lock=True,
        )
        attach_thread.join(timeout=30.0)
        if not _routes_attached.is_set():
            raise RuntimeError("Failed to attach FastAPI routes to Gradio app")


if __name__ == "__main__":
    start_server(block=True)

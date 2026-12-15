import { Activity, BarChart3, Gauge } from "lucide-react";

export default function Header({
  activeTab,
  onTabChange,
  health,
  healthError,
  onCheckHealth,
}) {
  return (
    <header className="border-b border-slate-800/90 bg-slate-900/75 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
            <Gauge className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white">
                CreditLens AI
              </h1>
              <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium uppercase tracking-wider text-slate-300">
                LightGBM + SHAP + Evidently
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Explainable Credit Risk Underwriting &amp; Production Data Drift Monitor
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onCheckHealth}
            title="Click to refresh backend health"
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              health?.model_loaded
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                : healthError
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15"
                : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.model_loaded
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                  : healthError
                  ? "bg-rose-400"
                  : "bg-amber-400 animate-pulse"
              }`}
            />
            {health?.model_loaded
              ? `Model v${health.model_version || "2.0"} • ${health.feature_count} Features${
                  health.metrics?.test_roc_auc
                    ? ` • AUC ${health.metrics.test_roc_auc.toFixed(3)}`
                    : ""
                }`
              : healthError
              ? "Backend Offline • Retry"
              : "Checking Model..."}
          </button>

          <nav
            role="tablist"
            aria-label="Primary sections"
            className="inline-flex rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "risk"}
              onClick={() => onTabChange("risk")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "risk"
                  ? "bg-sky-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Credit Risk &amp; SHAP Explainability
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "drift"}
              onClick={() => onTabChange("drift")}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                activeTab === "drift"
                  ? "bg-sky-500 text-slate-950 shadow-sm"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              MLOps Data Drift Monitor
            </button>
          </nav>
        </div>
      </div>
    </header>
  );
}

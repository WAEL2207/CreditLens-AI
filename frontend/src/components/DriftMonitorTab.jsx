import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
  Zap,
} from "lucide-react";
import {
  DRIFT_SCENARIOS,
  formatDriftScore,
  formatMean,
} from "../constants";

export default function DriftMonitorTab({
  scenario,
  driftData,
  driftLoading,
  driftError,
  onScenarioChange,
  onRefresh,
}) {
  const [featureQuery, setFeatureQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const filteredDriftFeatures = useMemo(() => {
    if (!driftData?.features) return [];
    const q = featureQuery.trim().toLowerCase();
    return driftData.features.filter((item) => {
      const matchesQuery = !q || item.feature.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "drifted" && item.drift_detected) ||
        (statusFilter === "stable" && !item.drift_detected);
      return matchesQuery && matchesStatus;
    });
  }, [driftData, featureQuery, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Scenario Toggle Bar */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-white">
                Evidently Production Drift Simulation
              </h2>
              {driftData?.cached && (
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                  <Zap className="h-3 w-3" />
                  Cached
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Compare simulated production batches against the 1,000-row stratified
              training baseline (K-S numerical &amp; Jensen-Shannon categorical tests)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {DRIFT_SCENARIOS.map((item) => {
              const selected = scenario === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={driftLoading}
                  onClick={() => onScenarioChange(item.id)}
                  title={item.description}
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${
                    selected
                      ? "border-sky-400 bg-sky-500 text-slate-950"
                      : "border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600 hover:text-white"
                  } disabled:opacity-60`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              disabled={driftLoading}
              onClick={onRefresh}
              title="Force recompute Evidently drift report"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${driftLoading ? "animate-spin" : ""}`}
              />
              Re-run
            </button>
          </div>
        </div>
        <p className="mt-2.5 text-xs text-slate-400">
          Active Scenario:{" "}
          <span className="font-semibold text-sky-300 capitalize">{scenario}</span> —{" "}
          {DRIFT_SCENARIOS.find((item) => item.id === scenario)?.description}
        </p>
      </section>

      {driftError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{driftError}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      )}

      {/* 3 Summary KPI Cards */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Dataset Drift Status
          </p>
          <div className="mt-3 flex items-center gap-2.5">
            {driftData ? (
              driftData.dataset_drift_detected ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-rose-500/40 bg-rose-500/15 px-3.5 py-1 text-sm font-semibold text-rose-300">
                  <ShieldAlert className="h-4 w-4" />
                  Drift Alert
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1 text-sm font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Healthy Baseline
                </span>
              )
            ) : (
              <span className="text-sm text-slate-500">
                {driftLoading ? "Loading..." : "--"}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Evidently dataset-level drift threshold: 50% share
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Drifted Features
          </p>
          <p className="mt-2.5 font-mono text-3xl font-bold text-white">
            {driftData
              ? `${driftData.drifted_features_count} / ${driftData.total_features}`
              : "--"}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Columns failing statistical distribution tests
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Overall Drift Share
          </p>
          <p className="mt-2.5 font-mono text-3xl font-bold text-white">
            {driftData ? `${(driftData.drift_share * 100).toFixed(1)}%` : "--"}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Proportion of monitored schema with drift
          </p>
        </div>
      </section>

      {/* Filterable Feature Drift Table */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={featureQuery}
              onChange={(e) => setFeatureQuery(e.target.value)}
              placeholder="Filter features (e.g. PAY_0, BILL)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: `All (${driftData?.total_features ?? 0})` },
              {
                id: "drifted",
                label: `Drifted (${driftData?.drifted_features_count ?? 0})`,
              },
              {
                id: "stable",
                label: `Stable (${
                  driftData
                    ? driftData.total_features - driftData.drifted_features_count
                    : 0
                })`,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === tab.id
                    ? "border-sky-400/60 bg-sky-500/15 text-sky-300"
                    : "border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="min-w-full divide-y divide-slate-800 text-left text-xs">
            <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">Feature</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Stat Test</th>
                <th className="px-4 py-3 text-right font-semibold">Drift Score</th>
                <th className="px-4 py-3 text-right font-semibold">
                  Reference Mean
                </th>
                <th className="px-4 py-3 text-right font-semibold">Current Mean</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {driftLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    Running Evidently DataDriftPreset report...
                  </td>
                </tr>
              ) : filteredDriftFeatures.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                    No features match the current filter.
                  </td>
                </tr>
              ) : (
                filteredDriftFeatures.map((item) => (
                  <tr
                    key={item.feature}
                    className={
                      item.drift_detected
                        ? "bg-rose-500/10 transition hover:bg-rose-500/15"
                        : "bg-slate-950/30 transition hover:bg-slate-900/60"
                    }
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-white">
                      {item.feature}
                    </td>
                    <td className="px-4 py-3">
                      {item.drift_detected ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                          Drift Detected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          Stable
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-300">{item.stattest_name}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-200">
                      {formatDriftScore(item.drift_score)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-300">
                      {formatMean(item.ref_mean)}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono font-medium ${
                        item.drift_detected ? "text-rose-300" : "text-slate-200"
                      }`}
                    >
                      {formatMean(item.curr_mean)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

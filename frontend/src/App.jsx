import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Gauge,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getDriftSummary, getHealth, predictRisk } from "./api";

const PRESETS = [
  {
    id: "low",
    label: "Low-Risk Prime Client",
    badge: "Prime",
    accent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    values: {
      LIMIT_BAL: 250000,
      AGE: 38,
      PAY_0: 0,
      PAY_2: 0,
      BILL_AMT1: 20000,
      PAY_AMT1: 15000,
    },
  },
  {
    id: "medium",
    label: "Borderline Applicant",
    badge: "Watchlist",
    accent: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    values: {
      LIMIT_BAL: 100000,
      AGE: 29,
      PAY_0: 1,
      PAY_2: 0,
      BILL_AMT1: 72000,
      PAY_AMT1: 3500,
    },
  },
  {
    id: "high",
    label: "High-Risk Default Profile",
    badge: "High Risk",
    accent: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    values: {
      LIMIT_BAL: 50000,
      AGE: 24,
      PAY_0: 2,
      PAY_2: 2,
      BILL_AMT1: 48500,
      PAY_AMT1: 500,
    },
  },
];

const SLIDER_CONTROLS = [
  {
    key: "LIMIT_BAL",
    label: "Credit Limit (LIMIT_BAL)",
    min: 10000,
    max: 500000,
    step: 5000,
    unit: "NT$",
    hint: "Total granted credit line",
  },
  {
    key: "AGE",
    label: "Applicant Age (AGE)",
    min: 20,
    max: 75,
    step: 1,
    unit: "yrs",
    hint: "Borrower age in years",
  },
  {
    key: "PAY_0",
    label: "Last Month Status (PAY_0)",
    min: -1,
    max: 4,
    step: 1,
    unit: "status",
    hint: "-1: paid duly, 0: revolving, 1-4: months delayed",
  },
  {
    key: "PAY_2",
    label: "Prior Month Status (PAY_2)",
    min: -1,
    max: 4,
    step: 1,
    unit: "status",
    hint: "2-month prior repayment status (-1 to 4)",
  },
  {
    key: "BILL_AMT1",
    label: "Current Statement (BILL_AMT1)",
    min: -5000,
    max: 300000,
    step: 500,
    unit: "NT$",
    hint: "Most recent monthly statement balance",
  },
  {
    key: "PAY_AMT1",
    label: "Last Payment (PAY_AMT1)",
    min: 0,
    max: 150000,
    step: 500,
    unit: "NT$",
    hint: "Amount paid on most recent statement",
  },
];

const DRIFT_SCENARIOS = [
  {
    id: "healthy",
    label: "Healthy",
    description: "In-distribution sample with tiny Gaussian jitter",
  },
  {
    id: "moderate",
    label: "Moderate",
    description: "25% credit limit contraction + rising short-term delays",
  },
  {
    id: "severe",
    label: "Severe",
    description: "Macroeconomic downturn across limits, bills, and delays",
  },
];

const RISK_TIER_STYLES = {
  Low: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    bar: "bg-emerald-500",
    text: "text-emerald-400",
  },
  Medium: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    bar: "bg-amber-500",
    text: "text-amber-400",
  },
  High: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/40",
    bar: "bg-rose-500",
    text: "text-rose-400",
  },
};

function formatPayStatus(val) {
  if (val <= -1) return `${val} (Paid duly)`;
  if (val === 0) return "0 (Revolving)";
  return `+${val} mo delay`;
}

function formatDriftScore(score) {
  if (score === 0) return "0.0000";
  if (Math.abs(score) < 0.0001) return score.toExponential(2);
  return score.toFixed(4);
}

function formatMean(value) {
  if (Math.abs(value) >= 100) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  return value.toFixed(3);
}

function ShapTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) {
    return null;
  }
  const item = payload[0].payload;
  const increases = item.direction === "increases_risk";

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur">
      <p className="font-semibold text-slate-100">{item.feature}</p>
      <div className="mt-1.5 space-y-1 text-slate-300">
        <p>
          Input Value:{" "}
          <span className="font-mono font-medium text-white">
            {Number(item.value).toLocaleString(undefined, {
              maximumFractionDigits: 4,
            })}
          </span>
        </p>
        <p>
          SHAP Impact:{" "}
          <span
            className={`font-mono font-semibold ${
              increases ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {item.shap_value >= 0 ? "+" : ""}
            {item.shap_value.toFixed(4)}
          </span>
        </p>
        <p className={increases ? "text-rose-300" : "text-emerald-300"}>
          {increases ? "Increases default risk" : "Decreases default risk"}
        </p>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState("risk");
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);

  // Tab 1 state
  const [formValues, setFormValues] = useState(PRESETS[1].values);
  const [activePreset, setActivePreset] = useState("medium");
  const [prediction, setPrediction] = useState(null);
  const [predictLoading, setPredictLoading] = useState(false);
  const [predictError, setPredictError] = useState("");

  // Tab 2 state
  const [scenario, setScenario] = useState("moderate");
  const [driftData, setDriftData] = useState(null);
  const [driftLoading, setDriftLoading] = useState(false);
  const [driftError, setDriftError] = useState("");
  const [featureQuery, setFeatureQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const checkHealth = useCallback(async () => {
    try {
      const data = await getHealth();
      setHealth(data);
      setHealthError(false);
    } catch {
      setHealthError(true);
    }
  }, []);

  const runPrediction = useCallback(async (payload) => {
    setPredictLoading(true);
    setPredictError("");
    try {
      const result = await predictRisk(payload);
      setPrediction(result);
    } catch (err) {
      setPredictError(err.message || "Failed to fetch risk prediction.");
    } finally {
      setPredictLoading(false);
    }
  }, []);

  const fetchDrift = useCallback(async (targetScenario) => {
    setDriftLoading(true);
    setDriftError("");
    try {
      const result = await getDriftSummary(targetScenario);
      setDriftData(result);
    } catch (err) {
      setDriftError(err.message || "Failed to fetch drift summary.");
    } finally {
      setDriftLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    runPrediction(PRESETS[1].values);
  }, [checkHealth, runPrediction]);

  useEffect(() => {
    if (activeTab === "drift" && !driftData && !driftLoading) {
      fetchDrift(scenario);
    }
  }, [activeTab, driftData, driftLoading, fetchDrift, scenario]);

  const handleFieldChange = (key, rawValue) => {
    const parsed = rawValue === "" ? 0 : Number(rawValue);
    if (Number.isNaN(parsed)) return;
    setActivePreset(null);
    setFormValues((prev) => ({ ...prev, [key]: parsed }));
  };

  const handlePresetClick = (preset) => {
    setActivePreset(preset.id);
    setFormValues(preset.values);
    runPrediction(preset.values);
  };

  const handleScenarioChange = (nextScenario) => {
    setScenario(nextScenario);
    fetchDrift(nextScenario);
  };

  const shapChartData = useMemo(() => {
    if (!prediction?.shap_contributions) return [];
    return prediction.shap_contributions;
  }, [prediction]);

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

  const tierStyle = prediction
    ? RISK_TIER_STYLES[prediction.risk_tier] || RISK_TIER_STYLES.Medium
    : RISK_TIER_STYLES.Medium;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Institutional Header */}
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
            {/* Live Health Indicator Pill */}
            <button
              type="button"
              onClick={checkHealth}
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
                ? `Model Ready • ${health.feature_count} Features`
                : healthError
                ? "Backend Offline • Retry"
                : "Checking Model..."}
            </button>

            {/* Primary Tab Switcher */}
            <nav
              aria-label="Primary sections"
              className="inline-flex rounded-xl border border-slate-800 bg-slate-950/90 p-1"
            >
              <button
                type="button"
                onClick={() => setActiveTab("risk")}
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
                onClick={() => setActiveTab("drift")}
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

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === "risk" ? (
          <div className="space-y-6">
            {/* One-Click Applicant Presets */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                  Instant Applicant Profiles
                </div>
                <span className="text-xs text-slate-500">
                  Select a preset to auto-fill sliders and score immediately
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {PRESETS.map((preset) => {
                  const selected = activePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                        selected
                          ? "border-sky-400/70 bg-sky-500/10 ring-1 ring-sky-400/40"
                          : "border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {preset.label}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Limit NT$ {preset.values.LIMIT_BAL.toLocaleString()} • PAY_0:{" "}
                          {preset.values.PAY_0}
                        </p>
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${preset.accent}`}
                      >
                        {preset.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Left Panel: Interactive Controls */}
              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-5">
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-sky-400" />
                    <h2 className="text-base font-semibold text-white">
                      Borrower Parameters
                    </h2>
                  </div>
                  <span className="text-xs text-slate-400">
                    Other 17 features use UCI baseline defaults
                  </span>
                </div>

                <div className="space-y-4">
                  {SLIDER_CONTROLS.map((ctrl) => {
                    const value = formValues[ctrl.key];
                    const isPayStatus =
                      ctrl.key === "PAY_0" || ctrl.key === "PAY_2";
                    return (
                      <div
                        key={ctrl.key}
                        className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`input-${ctrl.key}`}
                            className="text-xs font-semibold text-slate-200"
                          >
                            {ctrl.label}
                          </label>
                          <div className="flex items-center gap-1.5">
                            <input
                              id={`input-${ctrl.key}`}
                              type="number"
                              min={ctrl.min}
                              max={ctrl.max}
                              step={ctrl.step}
                              value={value}
                              onChange={(e) =>
                                handleFieldChange(ctrl.key, e.target.value)
                              }
                              className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-right font-mono text-xs font-semibold text-white focus:border-sky-400 focus:outline-none"
                            />
                            <span className="w-10 text-[11px] text-slate-400">
                              {ctrl.unit}
                            </span>
                          </div>
                        </div>

                        <input
                          type="range"
                          min={ctrl.min}
                          max={ctrl.max}
                          step={ctrl.step}
                          value={Math.min(Math.max(value, ctrl.min), ctrl.max)}
                          onChange={(e) =>
                            handleFieldChange(ctrl.key, e.target.value)
                          }
                          aria-label={ctrl.label}
                          className="mt-2.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-800"
                        />

                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                          <span>{ctrl.hint}</span>
                          {isPayStatus && (
                            <span className="font-mono text-sky-300">
                              {formatPayStatus(value)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={predictLoading}
                  onClick={() => runPrediction(formValues)}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${predictLoading ? "animate-spin" : ""}`}
                  />
                  {predictLoading
                    ? "Running Risk Assessment..."
                    : "Run Risk Assessment"}
                </button>
              </section>

              {/* Right Panel: Risk Output + Engineered Ratios + SHAP BarChart */}
              <section className="space-y-6 lg:col-span-7">
                {predictError && (
                  <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                    <span>{predictError}</span>
                  </div>
                )}

                {/* Probability & Risk Tier Card */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Predicted Default Probability
                      </p>
                      <div className="mt-2 flex items-baseline gap-3">
                        <span className="font-mono text-4xl font-bold tracking-tight text-white">
                          {prediction
                            ? `${(prediction.default_probability * 100).toFixed(1)}%`
                            : "--"}
                        </span>
                        {prediction && (
                          <span className="font-mono text-xs text-slate-400">
                            SHAP base log-odds: {prediction.base_value.toFixed(4)}
                          </span>
                        )}
                      </div>
                    </div>

                    {prediction && (
                      <div
                        className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold ${tierStyle.badge}`}
                      >
                        {prediction.risk_tier === "Low" ? (
                          <ShieldCheck className="h-4 w-4" />
                        ) : (
                          <ShieldAlert className="h-4 w-4" />
                        )}
                        {prediction.risk_tier} Risk Tier
                      </div>
                    )}
                  </div>

                  {/* Probability Gauge Bar */}
                  <div className="mt-4">
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${tierStyle.bar}`}
                        style={{
                          width: prediction
                            ? `${Math.min(
                                100,
                                Math.max(2, prediction.default_probability * 100)
                              )}%`
                            : "0%",
                        }}
                      />
                    </div>
                    <div className="mt-1.5 flex justify-between text-[11px] text-slate-500">
                      <span>0% (Low &lt; 35%)</span>
                      <span>35% – 65% (Medium)</span>
                      <span>100% (High &gt; 65%)</span>
                    </div>
                  </div>
                </div>

                {/* Engineered Domain Ratios */}
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs font-medium text-slate-400">
                      UTILIZATION_RATIO
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold text-white">
                      {prediction
                        ? `${(
                            prediction.engineered_features.UTILIZATION_RATIO * 100
                          ).toFixed(1)}%`
                        : "--"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      BILL_AMT1 / (LIMIT_BAL + 1)
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs font-medium text-slate-400">
                      AVG_PAY_DELAY
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold text-white">
                      {prediction
                        ? prediction.engineered_features.AVG_PAY_DELAY.toFixed(2)
                        : "--"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      6-month mean repayment status
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs font-medium text-slate-400">
                      PAY_TO_BILL_RATIO
                    </p>
                    <p className="mt-2 font-mono text-2xl font-bold text-white">
                      {prediction
                        ? prediction.engineered_features.PAY_TO_BILL_RATIO.toFixed(
                            3
                          )
                        : "--"}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      PAY_AMT1 / (|BILL_AMT1| + 1)
                    </p>
                  </div>
                </div>

                {/* Top 10 SHAP Feature Attributions Horizontal BarChart */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Top 10 Local SHAP Feature Contributions
                      </h3>
                      <p className="text-xs text-slate-400">
                        Log-odds impact relative to baseline expectation
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-rose-300">
                        <TrendingUp className="h-3.5 w-3.5 text-rose-400" />
                        Increases Risk
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-emerald-300">
                        <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                        Decreases Risk
                      </span>
                    </div>
                  </div>

                  <div className="h-[360px] w-full">
                    {shapChartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={shapChartData}
                          layout="vertical"
                          margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#1e293b"
                            horizontal={false}
                          />
                          <XAxis
                            type="number"
                            stroke="#94a3b8"
                            tick={{ fill: "#94a3b8", fontSize: 11 }}
                            tickFormatter={(val) => val.toFixed(2)}
                          />
                          <YAxis
                            type="category"
                            dataKey="feature"
                            width={142}
                            stroke="#94a3b8"
                            tick={{ fill: "#e2e8f0", fontSize: 11 }}
                          />
                          <Tooltip
                            content={<ShapTooltip />}
                            cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                          />
                          <ReferenceLine x={0} stroke="#64748b" strokeWidth={1.5} />
                          <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                            {shapChartData.map((entry) => (
                              <Cell
                                key={entry.feature}
                                fill={
                                  entry.direction === "increases_risk"
                                    ? "#f43f5e"
                                    : "#10b981"
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex h-full items-center justify-center text-sm text-slate-500">
                        {predictLoading
                          ? "Computing SHAP attributions..."
                          : "Run an assessment to inspect SHAP feature impacts."}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* Tab 2: MLOps Data Drift Monitor */
          <div className="space-y-6">
            {/* Scenario Toggle Bar */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Evidently Production Drift Simulation
                  </h2>
                  <p className="text-xs text-slate-400">
                    Compare simulated production batches against the 1,000-row stratified
                    training baseline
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
                        onClick={() => handleScenarioChange(item.id)}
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
                    onClick={() => fetchDrift(scenario)}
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
                <span className="font-semibold text-sky-300 capitalize">
                  {scenario}
                </span>{" "}
                —{" "}
                {
                  DRIFT_SCENARIOS.find((item) => item.id === scenario)
                    ?.description
                }
              </p>
            </section>

            {driftError && (
              <div className="flex items-center gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{driftError}</span>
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
                    <span className="text-sm text-slate-500">Loading...</span>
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
                  {driftData
                    ? `${(driftData.drift_share * 100).toFixed(1)}%`
                    : "--"}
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
                    {
                      id: "all",
                      label: `All (${driftData?.total_features ?? 0})`,
                    },
                    {
                      id: "drifted",
                      label: `Drifted (${driftData?.drifted_features_count ?? 0})`,
                    },
                    {
                      id: "stable",
                      label: `Stable (${
                        driftData
                          ? driftData.total_features -
                            driftData.drifted_features_count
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
                      <th className="px-4 py-3 text-right font-semibold">
                        Drift Score
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Reference Mean
                      </th>
                      <th className="px-4 py-3 text-right font-semibold">
                        Current Mean
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {driftLoading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-slate-400"
                        >
                          Running Evidently DataDriftPreset report...
                        </td>
                      </tr>
                    ) : filteredDriftFeatures.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-4 py-10 text-center text-slate-400"
                        >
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
                          <td className="px-4 py-3 text-slate-300">
                            {item.stattest_name}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-200">
                            {formatDriftScore(item.drift_score)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-300">
                            {formatMean(item.ref_mean)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono font-medium ${
                              item.drift_detected
                                ? "text-rose-300"
                                : "text-slate-200"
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
        )}
      </main>
    </div>
  );
}

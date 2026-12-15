import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  DEMOGRAPHIC_SELECTS,
  HISTORICAL_BILL_KEYS,
  HISTORICAL_PAY_AMT_KEYS,
  HISTORICAL_PAY_KEYS,
  PRESETS,
  RISK_TIER_STYLES,
  SLIDER_CONTROLS,
  formatPayStatus,
} from "../constants";
import ShapChart from "./ShapChart";

function clampValue(num, min, max, isInteger = false) {
  const clamped = Math.min(Math.max(num, min), max);
  return isInteger ? Math.round(clamped) : clamped;
}

export default function RiskScoringTab({
  formValues,
  activePreset,
  prediction,
  predictLoading,
  predictError,
  onFieldChange,
  onPresetClick,
  onRunPrediction,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [draftInputs, setDraftInputs] = useState({});

  const tierStyle = prediction
    ? RISK_TIER_STYLES[prediction.risk_tier] || RISK_TIER_STYLES.Medium
    : RISK_TIER_STYLES.Medium;

  const shapChartData = prediction?.shap_contributions ?? [];

  const handleNumberInputChange = (key, rawValue) => {
    setDraftInputs((prev) => ({ ...prev, [key]: rawValue }));
    if (rawValue === "" || rawValue === "-") return;
    const parsed = Number(rawValue);
    if (!Number.isNaN(parsed)) {
      onFieldChange(key, parsed);
    }
  };

  const handleNumberInputBlur = (key, min, max, isInteger = false) => {
    const raw = draftInputs[key];
    setDraftInputs((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    if (raw === undefined) return;
    const parsed = Number(raw);
    const fallback = formValues[key] ?? min;
    const safe = Number.isNaN(parsed) || raw === "" || raw === "-"
      ? clampValue(fallback, min, max, isInteger)
      : clampValue(parsed, min, max, isInteger);
    onFieldChange(key, safe);
  };

  const handleSubmit = () => {
    const sanitized = { ...formValues };
    for (const ctrl of SLIDER_CONTROLS) {
      sanitized[ctrl.key] = clampValue(
        Number(sanitized[ctrl.key] ?? ctrl.min),
        ctrl.hardMin,
        ctrl.hardMax,
        ctrl.integer
      );
    }
    for (const key of HISTORICAL_PAY_KEYS) {
      sanitized[key] = clampValue(Number(sanitized[key] ?? 0), -2, 8, true);
    }
    for (const key of HISTORICAL_BILL_KEYS) {
      sanitized[key] = clampValue(Number(sanitized[key] ?? 0), -500000, 5000000);
    }
    for (const key of HISTORICAL_PAY_AMT_KEYS) {
      sanitized[key] = clampValue(Number(sanitized[key] ?? 0), 0, 5000000);
    }
    setDraftInputs({});
    onRunPrediction(sanitized);
  };

  const handlePresetSelection = (preset) => {
    setDraftInputs({});
    onPresetClick(preset);
  };

  return (
    <div className="space-y-6">
      {/* One-Click Coherent 23-Feature Applicant Presets */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            <Sparkles className="h-3.5 w-3.5 text-sky-400" />
            Instant Applicant Profiles
          </div>
          <span className="text-xs text-slate-500">
            Full 23-feature coherent profiles — click to populate &amp; score immediately
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {PRESETS.map((preset) => {
            const selected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetSelection(preset)}
                className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                  selected
                    ? "border-sky-400/70 bg-sky-500/10 ring-1 ring-sky-400/40"
                    : "border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-white">{preset.label}</p>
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
            <span className="text-xs text-slate-400">23 Raw Inputs</span>
          </div>

          <div className="space-y-4">
            {SLIDER_CONTROLS.map((ctrl) => {
              const value = formValues[ctrl.key];
              const displayValue =
                draftInputs[ctrl.key] !== undefined ? draftInputs[ctrl.key] : value;
              const isPayStatus = ctrl.key === "PAY_0" || ctrl.key === "PAY_2";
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
                        min={ctrl.hardMin}
                        max={ctrl.hardMax}
                        step={ctrl.step}
                        value={displayValue}
                        onChange={(e) =>
                          handleNumberInputChange(ctrl.key, e.target.value)
                        }
                        onBlur={() =>
                          handleNumberInputBlur(
                            ctrl.key,
                            ctrl.hardMin,
                            ctrl.hardMax,
                            ctrl.integer
                          )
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
                    value={clampValue(Number(value), ctrl.min, ctrl.max)}
                    onChange={(e) => {
                      setDraftInputs((prev) => {
                        const next = { ...prev };
                        delete next[ctrl.key];
                        return next;
                      });
                      onFieldChange(ctrl.key, Number(e.target.value));
                    }}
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

          {/* Collapsible Advanced Drawer for Remaining 17 Raw UCI Features */}
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60">
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              aria-expanded={showAdvanced}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-300 transition hover:text-white"
            >
              <span>Advanced History &amp; Demographics (17 Features)</span>
              {showAdvanced ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showAdvanced && (
              <div className="space-y-4 border-t border-slate-800 p-3.5 text-xs">
                <div className="grid gap-3 sm:grid-cols-3">
                  {DEMOGRAPHIC_SELECTS.map((field) => (
                    <div key={field.key}>
                      <label
                        htmlFor={`select-${field.key}`}
                        className="mb-1 block text-[11px] font-medium text-slate-400"
                      >
                        {field.label}
                      </label>
                      <select
                        id={`select-${field.key}`}
                        value={formValues[field.key]}
                        onChange={(e) =>
                          onFieldChange(field.key, Number(e.target.value))
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white focus:border-sky-400 focus:outline-none"
                      >
                        {field.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                    Historical Repayment Delays (Months 3–6, range -2 to 8)
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {HISTORICAL_PAY_KEYS.map((key) => (
                      <label key={key} className="block">
                        <span className="mb-0.5 block font-mono text-[10px] text-slate-400">
                          {key}
                        </span>
                        <input
                          type="number"
                          min={-2}
                          max={8}
                          step={1}
                          value={
                            draftInputs[key] !== undefined
                              ? draftInputs[key]
                              : formValues[key]
                          }
                          onChange={(e) =>
                            handleNumberInputChange(key, e.target.value)
                          }
                          onBlur={() => handleNumberInputBlur(key, -2, 8, true)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                    Historical Statement Balances (NT$, Months 2–6)
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {HISTORICAL_BILL_KEYS.map((key) => (
                      <label key={key} className="block">
                        <span className="mb-0.5 block font-mono text-[10px] text-slate-400">
                          {key}
                        </span>
                        <input
                          type="number"
                          step={500}
                          value={
                            draftInputs[key] !== undefined
                              ? draftInputs[key]
                              : formValues[key]
                          }
                          onChange={(e) =>
                            handleNumberInputChange(key, e.target.value)
                          }
                          onBlur={() =>
                            handleNumberInputBlur(key, -500000, 5000000)
                          }
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                    Historical Payments (NT$, Months 2–6)
                  </p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {HISTORICAL_PAY_AMT_KEYS.map((key) => (
                      <label key={key} className="block">
                        <span className="mb-0.5 block font-mono text-[10px] text-slate-400">
                          {key}
                        </span>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={
                            draftInputs[key] !== undefined
                              ? draftInputs[key]
                              : formValues[key]
                          }
                          onChange={(e) =>
                            handleNumberInputChange(key, e.target.value)
                          }
                          onBlur={() => handleNumberInputBlur(key, 0, 5000000)}
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={predictLoading}
            onClick={handleSubmit}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${predictLoading ? "animate-spin" : ""}`}
            />
            {predictLoading ? "Running Risk Assessment..." : "Run Risk Assessment"}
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
                  Calibrated Default Probability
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
                <span>0% (Low &lt; 25%)</span>
                <span>25% – 55% (Medium)</span>
                <span>100% (High &gt; 55%)</span>
              </div>
            </div>
          </div>

          {/* Engineered Domain Ratios (Primary 3 + 4 Behavioral Trend KPIs) */}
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
                6M Avg:{" "}
                {prediction
                  ? `${(
                      prediction.engineered_features.AVG_UTILIZATION_6M * 100
                    ).toFixed(1)}%`
                  : "--"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-xs font-medium text-slate-400">AVG_PAY_DELAY</p>
              <p className="mt-2 font-mono text-2xl font-bold text-white">
                {prediction
                  ? prediction.engineered_features.AVG_PAY_DELAY.toFixed(2)
                  : "--"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Max: {prediction ? prediction.engineered_features.MAX_PAY_DELAY : "--"} •{" "}
                Delinquent Mos:{" "}
                {prediction ? prediction.engineered_features.DELINQUENT_MONTHS : "--"}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-xs font-medium text-slate-400">
                PAY_TO_BILL_RATIO
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-white">
                {prediction
                  ? prediction.engineered_features.PAY_TO_BILL_RATIO.toFixed(3)
                  : "--"}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Bill Trend:{" "}
                {prediction
                  ? `${
                      prediction.engineered_features.BILL_TREND >= 0 ? "+" : ""
                    }${(prediction.engineered_features.BILL_TREND * 100).toFixed(1)}%`
                  : "--"}
              </p>
            </div>
          </div>

          <ShapChart data={shapChartData} loading={predictLoading} />
        </section>
      </div>
    </div>
  );
}

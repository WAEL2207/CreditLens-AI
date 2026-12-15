import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  FlaskConical,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  Zap,
} from "lucide-react";
import {
  CSV_MAX_ROWS,
  CSV_MIN_ROWS,
  DRIFT_SCENARIOS,
  PRESETS,
  FEATURE_INFO,
  describeStatTest,
  featureLabel,
  formatDriftScore,
  formatMean,
} from "../constants";
import { buildTemplateCsv, downloadText, parseApplicantCsv } from "../lib/csv";
import { Alert, Card, CardHeader, InfoTip, Skeleton } from "./ui";

const RELATIVE_KINDS = new Set(["money", "years"]);

/**
 * Describe how a feature's average moved. Money and age use a % change;
 * ratios use percentage points; codes and counts use the raw difference,
 * since a % change of a value near zero (like repayment status) is misleading.
 * `size` is a comparable magnitude used to rank the biggest changes.
 */
function describeChange(item) {
  const kind = FEATURE_INFO[item.feature]?.kind;
  const diff = item.curr_mean - item.ref_mean;
  if (RELATIVE_KINDS.has(kind)) {
    const base = Math.abs(item.ref_mean);
    const rel = base < 1e-9 ? 0 : diff / base;
    const pct = rel * 100;
    const text = Math.abs(pct) < 0.5 ? "±0%" : `${pct > 0 ? "+" : ""}${pct.toFixed(Math.abs(pct) < 10 ? 1 : 0)}%`;
    return { text, size: Math.abs(rel), up: diff > 0 };
  }
  if (kind === "percent") {
    const pts = diff * 100;
    const text = Math.abs(pts) < 0.5 ? "±0 pts" : `${pts > 0 ? "+" : ""}${pts.toFixed(0)} pts`;
    return { text, size: Math.abs(diff), up: diff > 0 };
  }
  const text = Math.abs(diff) < 0.005 ? "±0" : `${diff > 0 ? "+" : ""}${diff.toFixed(2)}`;
  return { text, size: Math.abs(diff) / (Math.abs(item.ref_mean) + 1), up: diff > 0 };
}

function ModeToggle({ mode, onChange }) {
  const options = [
    { id: "simulated", label: "Try a scenario", icon: FlaskConical },
    { id: "custom", label: "Check my own data", icon: FileUp },
  ];
  return (
    <div role="tablist" aria-label="Drift source" className="inline-flex rounded-xl border border-slate-800 bg-slate-950/80 p-1">
      {options.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          onClick={() => onChange(id)}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
            mode === id ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}

function UploadPanel({ onAnalyze, loading, error }) {
  const inputRef = useRef(null);
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = async (file) => {
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setParsed(parseApplicantCsv(text));
  };

  const count = parsed?.records.length ?? 0;
  const tooFew = parsed && count < CSV_MIN_ROWS;
  const tooMany = parsed && count > CSV_MAX_ROWS;
  const ready = parsed && !tooFew && !tooMany;

  const template = () => {
    const rows = Array.from({ length: CSV_MIN_ROWS }, (_, i) => PRESETS[i % PRESETS.length].values);
    downloadText("creditlens-batch-template.csv", buildTemplateCsv(rows));
  };

  return (
    <Card>
      <CardHeader
        icon={Upload}
        title="Check your own batch of clients"
        subtitle={`Upload a CSV of recent clients (${CSV_MIN_ROWS}–${CSV_MAX_ROWS.toLocaleString()} rows) with the same 23 columns the model uses. It's compared with the training data.`}
        action={
          <button
            type="button"
            onClick={template}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download template
          </button>
        }
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
          dragging ? "border-sky-400 bg-sky-500/5" : "border-slate-700 bg-slate-950/40"
        }`}
      >
        <FileUp className="h-6 w-6 text-slate-500" aria-hidden="true" />
        <p className="text-sm text-slate-300">
          Drag a CSV file here, or{" "}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="font-semibold text-sky-300 underline-offset-2 hover:underline"
          >
            choose a file
          </button>
        </p>
        <p className="text-xs text-slate-500">
          Columns: LIMIT_BAL, SEX, EDUCATION, MARRIAGE, AGE, PAY_0…PAY_6, BILL_AMT1…6, PAY_AMT1…6
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {parsed && (
        <div className="mt-4 space-y-2 text-sm">
          <p className="text-slate-300">
            <span className="font-medium text-white">{fileName}</span>: {count.toLocaleString()} valid
            row{count === 1 ? "" : "s"} found.
          </p>
          {parsed.errors.map((msg) => (
            <p key={msg} className="text-xs text-amber-300">
              {msg}
            </p>
          ))}
          {tooFew && (
            <p className="text-xs text-rose-300">At least {CSV_MIN_ROWS} rows are needed for a reliable comparison.</p>
          )}
          {tooMany && (
            <p className="text-xs text-rose-300">At most {CSV_MAX_ROWS.toLocaleString()} rows can be checked at once.</p>
          )}
        </div>
      )}

      {error && (
        <div className="mt-3">
          <Alert>
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>{error}</span>
          </Alert>
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          disabled={!ready || loading}
          onClick={() => onAnalyze(parsed.records)}
          className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading && <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? "Analyzing..." : "Analyze batch"}
        </button>
      </div>
    </Card>
  );
}

function DriftSummary({ data, loading, sourceLabel }) {
  if (!data) {
    return loading ? (
      <div className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
    ) : null;
  }

  const drifted = data.dataset_drift_detected;
  const sharePct = (data.drift_share * 100).toFixed(0);

  return (
    <div className="space-y-4">
      <div
        className={`flex items-start gap-3 rounded-2xl border p-5 ${
          drifted ? "border-rose-500/40 bg-rose-500/10" : "border-emerald-500/40 bg-emerald-500/10"
        }`}
      >
        {drifted ? (
          <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-rose-400" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" aria-hidden="true" />
        )}
        <div>
          <p className={`text-lg font-semibold ${drifted ? "text-rose-200" : "text-emerald-200"}`}>
            {drifted
              ? "The data has shifted a lot. Scores may be less reliable."
              : data.drifted_features_count > 0
              ? "Some features changed, but not enough to raise an alert."
              : "New data looks like the training data."}
          </p>
          <p className="mt-1 text-sm text-slate-300">
            {sourceLabel}: {data.drifted_features_count} of {data.total_features} features changed
            significantly ({sharePct}%). An alert is raised when half or more change.
            {drifted && " Consider reviewing recent decisions and retraining the model on newer data."}
          </p>
          {data.cached && (
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-sky-300">
              <Zap className="h-3 w-3" aria-hidden="true" /> Saved result. Press "Re-run" to recompute.
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Features changed</p>
          <p className="mt-2 tabular-nums text-3xl font-bold text-white">
            {data.drifted_features_count}
            <span className="text-lg text-slate-500"> / {data.total_features}</span>
          </p>
        </Card>
        <Card>
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Share changed
            <InfoTip text="Evidently raises a dataset-level drift alert when 50% or more of the features fail their statistical test." />
          </p>
          <p className="mt-2 tabular-nums text-3xl font-bold text-white">{sharePct}%</p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full ${drifted ? "bg-rose-500" : "bg-emerald-500"}`}
              style={{ width: `${Math.min(100, data.drift_share * 100)}%` }}
            />
          </div>
        </Card>
        <Card>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Status</p>
          <p className={`mt-2 text-2xl font-bold ${drifted ? "text-rose-300" : "text-emerald-300"}`}>
            {drifted ? "Drift alert" : "Stable"}
          </p>
          <p className="mt-1 text-xs text-slate-500">Alert threshold: 50% of features</p>
        </Card>
      </div>
    </div>
  );
}

function BiggestChanges({ features }) {
  const top = features
    .filter((f) => f.drift_detected)
    .map((f) => ({ ...f, change: describeChange(f) }))
    .sort((a, b) => b.change.size - a.change.size)
    .slice(0, 6);
  if (top.length === 0) return null;
  const maxSize = Math.max(...top.map((f) => f.change.size), 1e-6);

  return (
    <Card>
      <CardHeader title="Biggest changes" subtitle="How the average moved for the features that changed. Money is shown in %, ratios in percentage points, and codes and counts as a plain difference." />
      <ul className="space-y-3">
        {top.map((f) => (
          <li key={f.feature} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 sm:grid-cols-[14rem_minmax(0,1fr)_5rem]">
            <span className="truncate text-sm text-slate-200" title={featureLabel(f.feature)}>
              {featureLabel(f.feature)}
            </span>
            <span className="order-3 col-span-2 h-2 rounded-full bg-slate-800 sm:order-none sm:col-span-1">
              <span
                className={`block h-full rounded-full ${f.change.up ? "bg-rose-500" : "bg-sky-500"}`}
                style={{ width: `${Math.max(4, (f.change.size / maxSize) * 100)}%` }}
              />
            </span>
            <span className={`text-right font-mono text-sm ${f.change.up ? "text-rose-300" : "text-sky-300"}`}>
              {f.change.text}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function FeatureTable({ features }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return features.filter((item) => {
      const matchesQuery =
        !q ||
        item.feature.toLowerCase().includes(q) ||
        featureLabel(item.feature).toLowerCase().includes(q);
      const matchesStatus =
        status === "all" ||
        (status === "drifted" && item.drift_detected) ||
        (status === "stable" && !item.drift_detected);
      return matchesQuery && matchesStatus;
    });
  }, [features, query, status]);

  const driftedCount = features.filter((f) => f.drift_detected).length;

  return (
    <Card>
      <CardHeader title="All features" subtitle="Each feature is tested separately against the training data." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search, e.g. balance, limit"
            aria-label="Search features"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: `All (${features.length})` },
            { id: "drifted", label: `Changed (${driftedCount})` },
            { id: "stable", label: `Stable (${features.length - driftedCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={status === tab.id}
              onClick={() => setStatus(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                status === tab.id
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
        <table className="min-w-full divide-y divide-slate-800 text-left text-sm">
          <thead className="bg-slate-950/90 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3 font-semibold">Feature</th>
              <th className="px-4 py-3 font-semibold">Status</th>
              <th className="px-4 py-3 text-right font-semibold">Training avg</th>
              <th className="px-4 py-3 text-right font-semibold">New avg</th>
              <th className="px-4 py-3 text-right font-semibold">Change</th>
              <th className="px-4 py-3 font-semibold">
                <span className="inline-flex items-center gap-1">
                  Test
                  <InfoTip text="K-S compares number distributions; the score is a p-value, and below 0.05 means changed. Jensen-Shannon compares category mixes; the score is a distance, and 0.1 or more means changed." />
                </span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-400">
                  No features match this filter.
                </td>
              </tr>
            ) : (
              rows.map((item) => {
                const change = describeChange(item);
                return (
                  <tr key={item.feature} className={item.drift_detected ? "bg-rose-500/5" : ""}>
                    <td className="px-4 py-2.5">
                      <p className="text-slate-100">{featureLabel(item.feature)}</p>
                      <p className="font-mono text-[11px] text-slate-500">{item.feature}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      {item.drift_detected ? (
                        <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                          Changed
                        </span>
                      ) : (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          Stable
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300">{formatMean(item.ref_mean)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-100">{formatMean(item.curr_mean)}</td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono ${
                        item.drift_detected ? "text-rose-300" : "text-slate-400"
                      }`}
                    >
                      {change.text}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-400">
                      {describeStatTest(item.stattest_name)}
                      <span className="ml-1.5 font-mono text-slate-500">{formatDriftScore(item.drift_score)}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function DriftMonitorTab({
  mode,
  onModeChange,
  scenario,
  driftData,
  driftLoading,
  driftError,
  onScenarioChange,
  onRefresh,
  customData,
  customLoading,
  customError,
  onAnalyzeCustom,
}) {
  const isCustom = mode === "custom";
  const data = isCustom ? customData : driftData;
  const loading = isCustom ? customLoading : driftLoading;
  const scenarioInfo = DRIFT_SCENARIOS.find((s) => s.id === scenario);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h2 className="text-xl font-semibold text-white">Monitor data drift</h2>
          <p className="mt-1 text-sm text-slate-400">
            A model is only reliable while new clients look like the ones it learned from. This
            page compares new data with a sample of training clients and flags the features that
            have changed.
          </p>
        </div>
        <ModeToggle mode={mode} onChange={onModeChange} />
      </div>

      {isCustom ? (
        <UploadPanel onAnalyze={onAnalyzeCustom} loading={customLoading} error={customError} />
      ) : (
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-white">Pick a what-if scenario</p>
            <button
              type="button"
              disabled={driftLoading}
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${driftLoading ? "animate-spin" : ""}`} aria-hidden="true" />
              Re-run
            </button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {DRIFT_SCENARIOS.map((item) => {
              const selected = scenario === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  disabled={driftLoading}
                  onClick={() => onScenarioChange(item.id)}
                  className={`rounded-xl border px-3.5 py-3 text-left transition disabled:opacity-70 ${
                    selected
                      ? "border-sky-400/70 bg-sky-500/10"
                      : "border-slate-800 bg-slate-950/60 hover:border-slate-600"
                  }`}
                >
                  <span className="block text-sm font-semibold text-white">{item.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">{item.description}</span>
                </button>
              );
            })}
          </div>
        </Card>
      )}

      {!isCustom && driftError && (
        <Alert
          action={
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold hover:bg-rose-500/30"
            >
              Try again
            </button>
          }
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>{driftError}</span>
        </Alert>
      )}

      {isCustom && !customData && !customLoading ? null : (
        <>
          <DriftSummary
            data={data}
            loading={loading}
            sourceLabel={isCustom ? "Your batch" : `${scenarioInfo?.label ?? "Scenario"} scenario`}
          />
          {data && !loading && (
            <>
              <BiggestChanges features={data.features} />
              <FeatureTable features={data.features} />
            </>
          )}
        </>
      )}
    </div>
  );
}

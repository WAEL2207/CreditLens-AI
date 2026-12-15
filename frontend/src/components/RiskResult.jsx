import { lazy, Suspense, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  Printer,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { RISK_TIERS, featureLabel, formatFeatureValue } from "../constants";
import RiskGauge from "./RiskGauge";
import { Alert, Card, CardHeader, InfoTip, Skeleton } from "./ui";

const ShapChart = lazy(() => import("./ShapChart"));

const STATUS_STYLES = {
  good: { dot: "bg-emerald-400", text: "text-emerald-300", label: "Healthy" },
  watch: { dot: "bg-amber-400", text: "text-amber-300", label: "Watch" },
  bad: { dot: "bg-rose-400", text: "text-rose-300", label: "Concern" },
};

function indicatorList(features) {
  const util = features.UTILIZATION_RATIO;
  const repaid = features.PAY_TO_BILL_RATIO;
  const late = features.DELINQUENT_MONTHS;
  const trend = features.BILL_TREND;
  return [
    {
      key: "UTILIZATION_RATIO",
      value: `${Math.round(util * 100)}%`,
      sub: `6-month average ${Math.round(features.AVG_UTILIZATION_6M * 100)}%`,
      status: util < 0.3 ? "good" : util < 0.8 ? "watch" : "bad",
      help: "How much of the credit limit the latest balance uses. Under 30% is healthy, over 80% is a concern.",
    },
    {
      key: "PAY_TO_BILL_RATIO",
      value: `${Math.round(repaid * 100)}%`,
      sub: "of the latest bill was paid",
      status: repaid >= 0.5 ? "good" : repaid >= 0.1 ? "watch" : "bad",
      help: "Latest payment divided by the latest balance. Paying back a large share of the bill is a good sign.",
    },
    {
      key: "DELINQUENT_MONTHS",
      value: `${Math.round(late)} of 6`,
      sub:
        features.MAX_PAY_DELAY > 0
          ? `worst: ${Math.round(features.MAX_PAY_DELAY)} month${features.MAX_PAY_DELAY > 1 ? "s" : ""} late`
          : "never late",
      status: late === 0 ? "good" : late <= 2 ? "watch" : "bad",
      help: "How many of the last 6 months had a late payment. Recent and repeated lateness is the strongest risk signal.",
    },
    {
      key: "BILL_TREND",
      value: `${trend >= 0 ? "+" : ""}${Math.round(trend * 100)}%`,
      sub: "of the limit, vs 5 months ago",
      status: trend <= 0.05 ? "good" : trend <= 0.3 ? "watch" : "bad",
      help: "How much the balance has grown over 6 months, measured against the credit limit. A fast-growing balance is a warning sign.",
    },
  ];
}

function ReasonList({ title, icon: Icon, items, tone, maxAbs }) {
  const bar = tone === "up" ? "bg-rose-500" : "bg-emerald-500";
  return (
    <div>
      <h4
        className={`mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${
          tone === "up" ? "text-rose-300" : "text-emerald-300"
        }`}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {title}
      </h4>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing significant.</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item) => (
            <li key={item.feature}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-slate-200">{featureLabel(item.feature)}</span>
                <span className="shrink-0 font-mono text-xs text-slate-400">
                  {formatFeatureValue(item.feature, item.value)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full ${bar}`}
                  style={{ width: `${Math.max(6, (Math.abs(item.shap_value) / maxAbs) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function RiskResult({ prediction, loading, error, stale, averageRate, onRetry }) {
  const [showChart, setShowChart] = useState(false);

  if (error && !prediction) {
    return (
      <Alert
        action={
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1 text-xs font-semibold hover:bg-rose-500/30"
          >
            Try again
          </button>
        }
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
        <span>Couldn't score this client: {error}</span>
      </Alert>
    );
  }

  if (!prediction) {
    return (
      <Card className="space-y-4">
        <Skeleton className="mx-auto h-32 w-56" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  const tier = RISK_TIERS[prediction.risk_tier] ?? RISK_TIERS.Medium;
  const pct = prediction.default_probability * 100;
  const outOf100 = Math.max(1, Math.round(pct));
  const ratio = averageRate ? prediction.default_probability / averageRate : null;

  const contributions = prediction.shap_contributions ?? [];
  const maxAbs = Math.max(...contributions.map((c) => Math.abs(c.shap_value)), 1e-6);
  const upReasons = contributions.filter((c) => c.direction === "increases_risk").slice(0, 4);
  const downReasons = contributions.filter((c) => c.direction === "decreases_risk").slice(0, 4);

  return (
    <div className={`space-y-5 transition-opacity ${loading ? "opacity-70" : ""}`} aria-live="polite">
      {error && (
        <Alert>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
          <span>Latest update failed ({error}). Showing the previous result.</span>
        </Alert>
      )}
      {stale && !loading && (
        <Alert tone="info">
          <span>You changed the form. Press "Score client" to update this result.</span>
        </Alert>
      )}

      {/* Headline score */}
      <Card className={`border ${tier.ring}`}>
        <div className="flex flex-col items-center gap-4 sm:flex-row lg:flex-col 2xl:flex-row">
          <div className="flex flex-col items-center">
            <RiskGauge probability={prediction.default_probability} color={tier.color} loading={loading} />
            <p className="-mt-2 tabular-nums text-4xl font-bold text-white">{pct.toFixed(1)}%</p>
            <p className="flex items-center gap-1 text-xs text-slate-400">
              chance of missing next payment
              <InfoTip text="The model's estimated probability that this client defaults on next month's payment. It's calibrated: across many clients scored at 30%, about 30 in 100 actually defaulted." />
            </p>
          </div>

          <div className="flex-1 space-y-3 text-center sm:text-left lg:text-center 2xl:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start lg:justify-center 2xl:justify-start">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${tier.badge}`}
              >
                {prediction.risk_tier === "Low" ? (
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                )}
                {tier.title}
              </span>
              <span className="text-sm font-semibold text-white">Suggested: {tier.decision}</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-300">{tier.advice}</p>
            <p className="text-sm leading-relaxed text-slate-400">
              Out of 100 clients like this one, about{" "}
              <span className="font-semibold text-white">{outOf100}</span> would miss their next
              payment.
              {ratio != null && (
                <>
                  {" "}
                  That's{" "}
                  <span className={`font-semibold ${ratio > 1.15 ? "text-rose-300" : ratio < 0.85 ? "text-emerald-300" : "text-slate-200"}`}>
                    {ratio > 1.15
                      ? `${ratio.toFixed(1)}× higher than`
                      : ratio < 0.85
                      ? `${(1 / ratio).toFixed(1)}× lower than`
                      : "about the same as"}
                  </span>{" "}
                  the average client ({(averageRate * 100).toFixed(0)}%).
                </>
              )}
            </p>
            <p className="text-[11px] text-slate-500">
              Bands: low under 25%, medium 25–55%, high over 55%. This is decision support, not
              an automatic decision.
            </p>
          </div>
        </div>
      </Card>

      {/* Why */}
      <Card>
        <CardHeader
          icon={BarChart3}
          title="Why this score?"
          subtitle="The factors that moved this client's score the most, compared with an average client."
        />
        <div className="grid gap-6 sm:grid-cols-2">
          <ReasonList title="Raising the risk" icon={TrendingUp} items={upReasons} tone="up" maxAbs={maxAbs} />
          <ReasonList title="Lowering the risk" icon={TrendingDown} items={downReasons} tone="down" maxAbs={maxAbs} />
        </div>

        <button
          type="button"
          onClick={() => setShowChart((v) => !v)}
          aria-expanded={showChart}
          className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-sky-200 print:hidden"
        >
          <ChevronDown className={`h-4 w-4 transition ${showChart ? "rotate-180" : ""}`} aria-hidden="true" />
          {showChart ? "Hide" : "Show"} detailed SHAP chart
        </button>
        {showChart && (
          <div className="mt-3 border-t border-slate-800 pt-4">
            <p className="mb-2 text-xs text-slate-400">
              Each bar is a SHAP value: how much that factor shifted the score in log-odds, starting
              from the model's average ({prediction.base_value.toFixed(2)}).
            </p>
            <Suspense fallback={<Skeleton className="h-[380px] w-full" />}>
              <ShapChart data={contributions} />
            </Suspense>
          </div>
        )}
      </Card>

      {/* Key indicators */}
      <Card>
        <CardHeader title="Key indicators" subtitle="Ratios the model computes from the form." />
        <div className="grid gap-3 sm:grid-cols-2">
          {indicatorList(prediction.engineered_features).map((item) => {
            const style = STATUS_STYLES[item.status];
            return (
              <div key={item.key} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                    {featureLabel(item.key)}
                    <InfoTip text={item.help} />
                  </span>
                  <span className={`flex items-center gap-1.5 text-[11px] font-semibold ${style.text}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                    {style.label}
                  </span>
                </div>
                <p className="mt-1.5 tabular-nums text-2xl font-bold text-white">{item.value}</p>
                <p className="text-xs text-slate-500">{item.sub}</p>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex justify-end print:hidden">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print or save as PDF
        </button>
      </div>
    </div>
  );
}

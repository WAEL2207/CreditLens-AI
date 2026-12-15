import { BookOpen, Database, Gauge, Scale, ShieldCheck } from "lucide-react";
import { RISK_TIERS, featureLabel } from "../constants";
import { API_BASE_URL } from "../api";
import { Card, CardHeader, InfoTip, Skeleton } from "./ui";

const METRICS = [
  {
    key: "test_roc_auc",
    label: "Ranking quality (ROC-AUC)",
    format: (v) => v.toFixed(3),
    help: "How well the model ranks risky clients above safe ones. 0.5 is a coin flip and 1.0 is perfect. Around 0.78 is typical for this dataset.",
  },
  {
    key: "test_pr_auc",
    label: "Precision-recall AUC",
    format: (v) => v.toFixed(3),
    help: "How well the model finds defaulters without too many false alarms. Compare it with the 22% default rate a random guess would score.",
  },
  {
    key: "test_ece",
    label: "Calibration error",
    format: (v) => `${(v * 100).toFixed(1)} pts`,
    help: "Average gap between predicted and actual default rates. Lower is better: under 1 point means the percentages can be read at face value.",
  },
  {
    key: "true_default_rate",
    label: "Average default rate",
    format: (v) => `${(v * 100).toFixed(1)}%`,
    help: "Share of clients in the held-out test set who actually defaulted.",
  },
];

const GLOSSARY = [
  ["Default", "Missing the next month's credit card payment."],
  ["SHAP value", "How much one factor pushed this client's score up or down compared with the average client."],
  ["Utilization", "Balance owed divided by the credit limit."],
  ["Repayment status", "-2 = card not used, -1 = paid in full, 0 = paid the minimum, 1-8 = months late."],
  ["Data drift", "When new clients start to look different from the training data, which makes scores less trustworthy."],
];

export default function AboutTab({ health, healthError }) {
  const metrics = health?.metrics;
  const excluded = health?.excluded_features ?? [];
  const disparateImpact = health?.fairness_audit?.by_sex?.disparate_impact_ratio ?? null;
  const rawInputs = 23 - excluded.length;

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h2 className="text-xl font-semibold text-white">About the model</h2>
        <p className="mt-1 text-sm text-slate-400">
          CreditLens AI estimates the chance that a credit card client misses next month's payment.
          It uses a LightGBM model trained on 30,000 real clients from the public UCI "Default of
          Credit Card Clients" dataset (Taiwan, 2005). Every score comes with its reasons.
        </p>
      </div>

      <Card>
        <CardHeader
          icon={Gauge}
          title="How accurate is it?"
          subtitle="Measured on 6,000 clients the model never saw during training."
        />
        {healthError ? (
          <p className="text-sm text-rose-300">The server is unreachable, so live metrics can't be shown.</p>
        ) : !health ? (
          <div className="grid gap-3 sm:grid-cols-4">
            {METRICS.map((m) => (
              <Skeleton key={m.key} className="h-20" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {METRICS.map((m) => (
              <div key={m.key} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  {m.label}
                  <InfoTip text={m.help} />
                </p>
                <p className="mt-1.5 tabular-nums text-2xl font-bold text-white">
                  {metrics?.[m.key] != null ? m.format(metrics[m.key]) : "n/a"}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={ShieldCheck} title="How to read a score" />
          <ul className="space-y-3">
            {Object.entries(RISK_TIERS).map(([key, tier]) => (
              <li key={key} className="flex gap-3">
                <span className={`mt-0.5 h-fit shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tier.badge}`}>
                  {key === "Low" ? "< 25%" : key === "Medium" ? "25–55%" : "> 55%"}
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {tier.title}: {tier.decision.toLowerCase()}
                  </p>
                  <p className="text-sm text-slate-400">{tier.advice}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader icon={Scale} title="Fairness and limits" />
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
            {disparateImpact != null && (
              <li>
                The model is checked for equal treatment of men and women: women are flagged at about{" "}
                {disparateImpact.toFixed(2)}× the rate of men
                {disparateImpact >= 0.8 ? ', which passes the common "four-fifths" rule' : ""}.
              </li>
            )}
            {excluded.length > 0 ? (
              <li>
                {excluded
                  .map((key, i) => (i === 0 ? featureLabel(key) : featureLabel(key).toLowerCase()))
                  .join(" and ")}{" "}
                {excluded.length > 1 ? "are" : "is"} not used to score clients. They're kept
                only to measure fairness. Marital status is still a model input; check the rules
                where you operate before any real use.
              </li>
            ) : (
              <li>
                Sex, age and marital status are model inputs. Many lending laws restrict using them,
                so check the rules where you operate before any real use.
              </li>
            )}
            <li>
              The data is from Taiwan in 2005, and amounts are in New Taiwan dollars. Scores for
              other markets or periods may be off; the drift monitor helps spot this.
            </li>
            <li>Use the score to support a person's decision, never to replace it.</li>
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={BookOpen} title="Glossary" />
          <dl className="space-y-2.5">
            {GLOSSARY.map(([term, def]) => (
              <div key={term}>
                <dt className="text-sm font-semibold text-white">{term}</dt>
                <dd className="text-sm text-slate-400">{def}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card>
          <CardHeader icon={Database} title="For developers" />
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">API</dt>
              <dd className="truncate font-mono text-slate-200">{API_BASE_URL}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Model version</dt>
              <dd className="font-mono text-slate-200">{health?.model_version ?? "n/a"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">Features</dt>
              <dd className="font-mono text-slate-200">
                {health?.feature_count ?? "n/a"} ({rawInputs} inputs + 7 computed)
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-400">CV ROC-AUC</dt>
              <dd className="font-mono text-slate-200">{metrics?.cv_roc_auc?.toFixed(3) ?? "n/a"}</dd>
            </div>
          </dl>
          <a
            href={`${API_BASE_URL}/docs`}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-block text-sm font-medium text-sky-300 hover:text-sky-200"
          >
            Open the interactive API docs →
          </a>
        </Card>
      </div>
    </div>
  );
}

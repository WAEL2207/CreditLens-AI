import { Play, RefreshCw } from "lucide-react";
import ApplicantForm from "./ApplicantForm";
import RiskResult from "./RiskResult";

export default function RiskScoringTab({
  formValues,
  activePreset,
  prediction,
  predictLoading,
  predictError,
  autoScore,
  stale,
  averageRate,
  excludedFeatures,
  onAutoScoreChange,
  onFieldChange,
  onReplaceValues,
  onPresetClick,
  onScore,
}) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-white">Assess a client</h2>
        <p className="mt-1 text-sm text-slate-400">
          Describe the client and their last 6 months on the card. You'll get their chance of
          missing the next payment, a suggested decision, and the reasons behind it.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 xl:col-span-7 print:hidden">
          <ApplicantForm
            values={formValues}
            activePreset={activePreset}
            excludedFeatures={excludedFeatures}
            onFieldChange={onFieldChange}
            onReplaceValues={onReplaceValues}
            onPresetClick={onPresetClick}
          />
        </div>

        <div className="lg:col-span-6 xl:col-span-5 print:col-span-12">
          <div className="space-y-4 lg:sticky lg:top-24">
            {/* Scoring controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3 print:hidden">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-300">
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoScore}
                  onClick={() => onAutoScoreChange(!autoScore)}
                  className={`relative h-5 w-9 rounded-full transition ${
                    autoScore ? "bg-sky-500" : "bg-slate-700"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                      autoScore ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </button>
                Update as I type
              </label>
              <button
                type="button"
                disabled={predictLoading}
                onClick={onScore}
                className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {predictLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                {predictLoading ? "Scoring..." : "Score client"}
              </button>
            </div>

            <RiskResult
              prediction={prediction}
              loading={predictLoading}
              error={predictError}
              stale={stale}
              averageRate={averageRate}
              onRetry={onScore}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

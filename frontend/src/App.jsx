import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { WifiOff } from "lucide-react";
import { API_BASE_URL, analyzeDriftBatch, getDriftSummary, getHealth, predictRisk } from "./api";
import Header, { TABS } from "./components/Header";
import RiskScoringTab from "./components/RiskScoringTab";
import { Alert, Skeleton } from "./components/ui";
import { PRESETS } from "./constants";
import { sameValues, sanitizeApplicant } from "./lib/applicant";

const DriftMonitorTab = lazy(() => import("./components/DriftMonitorTab"));
const AboutTab = lazy(() => import("./components/AboutTab"));

const AUTO_SCORE_DELAY_MS = 450;
const FALLBACK_DEFAULT_RATE = 0.221;

function tabFromHash() {
  const id = window.location.hash.replace("#", "");
  return TABS.some((tab) => tab.id === id) ? id : "risk";
}

export default function App() {
  const [activeTab, setActiveTab] = useState(tabFromHash);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(false);

  // Scoring state
  const [formValues, setFormValues] = useState(PRESETS[1].values);
  const [activePreset, setActivePreset] = useState("medium");
  const [autoScore, setAutoScore] = useState(true);
  const [prediction, setPrediction] = useState(null);
  const [scoredValues, setScoredValues] = useState(null);
  const [predictLoading, setPredictLoading] = useState(false);
  const [predictError, setPredictError] = useState("");

  // Drift state
  const [driftMode, setDriftMode] = useState("simulated");
  const [scenario, setScenario] = useState("moderate");
  const [driftData, setDriftData] = useState(null);
  const [driftLoading, setDriftLoading] = useState(false);
  const [driftError, setDriftError] = useState("");
  const [customDrift, setCustomDrift] = useState(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState("");

  // AbortControllers prevent stale out-of-order responses from overwriting newer state.
  const predictAbortRef = useRef(null);
  const driftAbortRef = useRef(null);

  const changeTab = useCallback((id) => {
    setActiveTab(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  useEffect(() => {
    const onHash = () => setActiveTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const checkHealth = useCallback(async () => {
    setHealthError(false);
    try {
      setHealth(await getHealth());
    } catch {
      setHealth(null);
      setHealthError(true);
    }
  }, []);

  const runPrediction = useCallback(async (values) => {
    predictAbortRef.current?.abort();
    const controller = new AbortController();
    predictAbortRef.current = controller;
    const payload = sanitizeApplicant(values);

    setPredictLoading(true);
    setPredictError("");
    try {
      const result = await predictRisk(payload, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setPrediction(result);
        setScoredValues(values);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setPredictError(err.message || "The scoring server didn't respond.");
    } finally {
      if (predictAbortRef.current === controller) setPredictLoading(false);
    }
  }, []);

  const fetchDrift = useCallback(async (targetScenario, { refresh = false } = {}) => {
    driftAbortRef.current?.abort();
    const controller = new AbortController();
    driftAbortRef.current = controller;

    setDriftLoading(true);
    setDriftError("");
    try {
      const result = await getDriftSummary(targetScenario, { refresh, signal: controller.signal });
      if (!controller.signal.aborted) setDriftData(result);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setDriftError(err.message || "Couldn't load the drift report.");
    } finally {
      if (driftAbortRef.current === controller) setDriftLoading(false);
    }
  }, []);

  const analyzeCustom = useCallback(async (records) => {
    setCustomLoading(true);
    setCustomError("");
    try {
      setCustomDrift(await analyzeDriftBatch(records));
    } catch (err) {
      setCustomError(err.message || "Couldn't analyze this file.");
    } finally {
      setCustomLoading(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    return () => {
      predictAbortRef.current?.abort();
      driftAbortRef.current?.abort();
    };
  }, [checkHealth]);

  // Re-score automatically (debounced) whenever the form changes, if enabled.
  // The first render scores immediately because scoredValues starts empty.
  useEffect(() => {
    if (!autoScore && scoredValues) return undefined;
    if (sameValues(formValues, scoredValues)) return undefined;
    const delay = scoredValues ? AUTO_SCORE_DELAY_MS : 0;
    const timer = setTimeout(() => runPrediction(formValues), delay);
    return () => clearTimeout(timer);
  }, [autoScore, formValues, scoredValues, runPrediction]);

  // Guard with !driftError so failed fetches never trigger an infinite retry loop.
  useEffect(() => {
    if (activeTab === "drift" && driftMode === "simulated" && !driftData && !driftLoading && !driftError) {
      fetchDrift(scenario);
    }
  }, [activeTab, driftMode, driftData, driftLoading, driftError, fetchDrift, scenario]);

  const handleFieldChange = useCallback((key, value) => {
    setActivePreset(null);
    setFormValues((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleReplaceValues = useCallback((values) => {
    setActivePreset(null);
    setFormValues(values);
  }, []);

  const handlePresetClick = useCallback(
    (preset) => {
      setActivePreset(preset.id);
      setFormValues(preset.values);
      if (!autoScore) runPrediction(preset.values);
    },
    [autoScore, runPrediction]
  );

  const handleScenarioChange = useCallback(
    (next) => {
      setScenario(next);
      fetchDrift(next);
    },
    [fetchDrift]
  );

  const stale = !autoScore && prediction != null && !sameValues(formValues, scoredValues);
  const averageRate = health?.metrics?.true_default_rate ?? FALLBACK_DEFAULT_RATE;
  const excludedFeatures = health?.excluded_features ?? [];

  const lazyFallback = (
    <div className="space-y-4">
      <Skeleton className="h-10 w-1/3" />
      <Skeleton className="h-40 w-full" />
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={changeTab}
        health={health}
        healthError={healthError}
        onCheckHealth={checkHealth}
      />

      <main
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        {healthError && (
          <div className="mb-5 print:hidden">
            <Alert
              tone="warning"
              action={
                <button
                  type="button"
                  onClick={checkHealth}
                  className="rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1 text-xs font-semibold hover:bg-amber-500/30"
                >
                  Retry
                </button>
              }
            >
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <span>
                Can't reach the scoring server at <code className="font-mono">{API_BASE_URL}</code>. If
                it's hosted on a free tier, it may be waking up; try again in a minute.
              </span>
            </Alert>
          </div>
        )}

        {activeTab === "risk" && (
          <RiskScoringTab
            formValues={formValues}
            activePreset={activePreset}
            prediction={prediction}
            predictLoading={predictLoading}
            predictError={predictError}
            autoScore={autoScore}
            stale={stale}
            averageRate={averageRate}
            excludedFeatures={excludedFeatures}
            onAutoScoreChange={setAutoScore}
            onFieldChange={handleFieldChange}
            onReplaceValues={handleReplaceValues}
            onPresetClick={handlePresetClick}
            onScore={() => runPrediction(formValues)}
          />
        )}

        {activeTab === "drift" && (
          <Suspense fallback={lazyFallback}>
            <DriftMonitorTab
              mode={driftMode}
              onModeChange={setDriftMode}
              scenario={scenario}
              driftData={driftData}
              driftLoading={driftLoading}
              driftError={driftError}
              onScenarioChange={handleScenarioChange}
              onRefresh={() => fetchDrift(scenario, { refresh: true })}
              customData={customDrift}
              customLoading={customLoading}
              customError={customError}
              onAnalyzeCustom={analyzeCustom}
            />
          </Suspense>
        )}

        {activeTab === "about" && (
          <Suspense fallback={lazyFallback}>
            <AboutTab health={health} healthError={healthError} />
          </Suspense>
        )}
      </main>

      <footer className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500 print:hidden">
        CreditLens AI · LightGBM, SHAP and Evidently · Decision support only, not financial advice
      </footer>
    </div>
  );
}

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { getDriftSummary, getHealth, predictRisk } from "./api";
import Header from "./components/Header";
import RiskScoringTab from "./components/RiskScoringTab";
import { PRESETS } from "./constants";

const DriftMonitorTab = lazy(() => import("./components/DriftMonitorTab"));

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

  // AbortControllers prevent stale out-of-order responses from overwriting newer state.
  const predictAbortRef = useRef(null);
  const driftAbortRef = useRef(null);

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
    predictAbortRef.current?.abort();
    const controller = new AbortController();
    predictAbortRef.current = controller;

    setPredictLoading(true);
    setPredictError("");
    try {
      const result = await predictRisk(payload, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setPrediction(result);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setPredictError(err.message || "Failed to fetch risk prediction.");
    } finally {
      if (predictAbortRef.current === controller) {
        setPredictLoading(false);
      }
    }
  }, []);

  const fetchDrift = useCallback(async (targetScenario, { refresh = false } = {}) => {
    driftAbortRef.current?.abort();
    const controller = new AbortController();
    driftAbortRef.current = controller;

    setDriftLoading(true);
    setDriftError("");
    try {
      const result = await getDriftSummary(targetScenario, {
        refresh,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setDriftData(result);
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setDriftError(err.message || "Failed to fetch drift summary.");
    } finally {
      if (driftAbortRef.current === controller) {
        setDriftLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    checkHealth();
    runPrediction(PRESETS[1].values);
    return () => {
      predictAbortRef.current?.abort();
      driftAbortRef.current?.abort();
    };
  }, [checkHealth, runPrediction]);

  // Guard with !driftError so failed fetches never trigger an infinite retry loop.
  useEffect(() => {
    if (activeTab === "drift" && !driftData && !driftLoading && !driftError) {
      fetchDrift(scenario);
    }
  }, [activeTab, driftData, driftLoading, driftError, fetchDrift, scenario]);

  const handleFieldChange = useCallback((key, parsedValue) => {
    setActivePreset(null);
    setFormValues((prev) => ({ ...prev, [key]: parsedValue }));
  }, []);

  const handlePresetClick = useCallback(
    (preset) => {
      setActivePreset(preset.id);
      setFormValues(preset.values);
      runPrediction(preset.values);
    },
    [runPrediction]
  );

  const handleScenarioChange = useCallback(
    (nextScenario) => {
      setScenario(nextScenario);
      fetchDrift(nextScenario);
    },
    [fetchDrift]
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        health={health}
        healthError={healthError}
        onCheckHealth={checkHealth}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {activeTab === "risk" ? (
          <RiskScoringTab
            formValues={formValues}
            activePreset={activePreset}
            prediction={prediction}
            predictLoading={predictLoading}
            predictError={predictError}
            onFieldChange={handleFieldChange}
            onPresetClick={handlePresetClick}
            onRunPrediction={runPrediction}
          />
        ) : (
          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center text-sm text-slate-400">
                Loading MLOps Data Drift Monitor...
              </div>
            }
          >
            <DriftMonitorTab
              scenario={scenario}
              driftData={driftData}
              driftLoading={driftLoading}
              driftError={driftError}
              onScenarioChange={handleScenarioChange}
              onRefresh={() => fetchDrift(scenario, { refresh: true })}
            />
          </Suspense>
        )}
      </main>
    </div>
  );
}

import { Activity, Gauge, Info, UserRoundSearch } from "lucide-react";

export const TABS = [
  { id: "risk", label: "Assess a client", short: "Assess", icon: UserRoundSearch },
  { id: "drift", label: "Monitor drift", short: "Drift", icon: Activity },
  { id: "about", label: "About the model", short: "About", icon: Info },
];

function StatusPill({ health, healthError, onCheckHealth }) {
  const ok = health?.model_loaded;
  const text = ok
    ? "Online"
    : healthError
    ? "Offline · retry"
    : "Connecting...";
  const version = ok ? ` · v${health.model_version || "2.0"}` : "";
  return (
    <button
      type="button"
      onClick={onCheckHealth}
      title={ok ? "The scoring server is running. Click to recheck." : "Click to check the server again"}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition ${
        ok
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
          : healthError
          ? "border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15"
          : "border-slate-700 bg-slate-800 text-slate-300"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          ok ? "bg-emerald-400" : healthError ? "bg-rose-400" : "animate-pulse bg-amber-400"
        }`}
      />
      <span className="whitespace-nowrap">
        {text}
        {version && <span className="hidden sm:inline">{version}</span>}
      </span>
    </button>
  );
}

export default function Header({ activeTab, onTabChange, health, healthError, onCheckHealth }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/90 bg-slate-950/85 backdrop-blur print:static print:border-0">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/15 text-sky-400">
              <Gauge className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight tracking-tight text-white">CreditLens AI</h1>
              <p className="text-xs text-slate-400">Explainable credit risk scoring</p>
            </div>
          </div>
          <div className="lg:hidden print:hidden">
            <StatusPill health={health} healthError={healthError} onCheckHealth={onCheckHealth} />
          </div>
        </div>

        <div className="flex items-center gap-3 print:hidden">
          <nav
            role="tablist"
            aria-label="Main sections"
            className="flex w-full overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/80 p-1 lg:w-auto"
          >
            {TABS.map(({ id, label, short, icon: Icon }) => (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                aria-controls={`panel-${id}`}
                onClick={() => onTabChange(id)}
                className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 lg:flex-none ${
                  activeTab === id ? "bg-sky-500 text-slate-950 shadow-sm" : "text-slate-300 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </nav>
          <div className="hidden lg:block">
            <StatusPill health={health} healthError={healthError} onCheckHealth={onCheckHealth} />
          </div>
        </div>
      </div>
    </header>
  );
}

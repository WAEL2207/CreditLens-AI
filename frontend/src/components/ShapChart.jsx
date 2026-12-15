import { TrendingDown, TrendingUp } from "lucide-react";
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

export default function ShapChart({ data, loading }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">
            Top 10 Local SHAP Feature Contributions
          </h3>
          <p className="text-xs text-slate-400">
            Exact additive log-odds impact relative to calibrated baseline expectation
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
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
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
                width={150}
                stroke="#94a3b8"
                tick={{ fill: "#e2e8f0", fontSize: 11 }}
              />
              <Tooltip
                content={<ShapTooltip />}
                cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
              />
              <ReferenceLine x={0} stroke="#64748b" strokeWidth={1.5} />
              <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
                {data.map((entry) => (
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
            {loading
              ? "Computing SHAP attributions..."
              : "Run an assessment to inspect SHAP feature impacts."}
          </div>
        )}
      </div>
    </div>
  );
}

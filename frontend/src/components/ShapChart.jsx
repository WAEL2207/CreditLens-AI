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
import { featureLabel, formatFeatureValue } from "../constants";

function ShapTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0].payload;
  const increases = item.direction === "increases_risk";

  return (
    <div className="max-w-xs rounded-lg border border-slate-700 bg-slate-950/95 px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-semibold text-slate-100">{item.label}</p>
      <p className="mt-1 text-slate-300">
        Value: <span className="font-mono text-white">{item.display}</span>
      </p>
      <p className={`mt-1 ${increases ? "text-rose-300" : "text-emerald-300"}`}>
        {increases ? "Pushes risk up" : "Pulls risk down"} (
        {item.shap_value >= 0 ? "+" : ""}
        {item.shap_value.toFixed(3)} log-odds)
      </p>
    </div>
  );
}

/** Detailed horizontal bar chart of the top SHAP contributions, in plain language. */
export default function ShapChart({ data }) {
  const rows = data.map((item) => ({
    ...item,
    label: featureLabel(item.feature),
    display: formatFeatureValue(item.feature, item.value),
  }));

  return (
    <div className="h-[380px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
          <XAxis
            type="number"
            stroke="#64748b"
            tick={{ fill: "#94a3b8", fontSize: 11 }}
            tickFormatter={(val) => val.toFixed(1)}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={190}
            stroke="#64748b"
            tick={{ fill: "#e2e8f0", fontSize: 11 }}
          />
          <Tooltip content={<ShapTooltip />} cursor={{ fill: "rgba(148, 163, 184, 0.08)" }} />
          <ReferenceLine x={0} stroke="#64748b" strokeWidth={1.5} />
          <Bar dataKey="shap_value" radius={[4, 4, 4, 4]}>
            {rows.map((entry) => (
              <Cell
                key={entry.feature}
                fill={entry.direction === "increases_risk" ? "#f43f5e" : "#10b981"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

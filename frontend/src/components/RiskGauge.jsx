import { RISK_THRESHOLDS } from "../constants";

const RADIUS = 80;
const CX = 100;
const CY = 100;

function polar(fraction) {
  const angle = Math.PI * (1 - fraction);
  return [CX + RADIUS * Math.cos(angle), CY - RADIUS * Math.sin(angle)];
}

function arcPath(from, to) {
  const [x1, y1] = polar(from);
  const [x2, y2] = polar(to);
  return `M ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 0 1 ${x2} ${y2}`;
}

/** Semi-circle gauge showing default probability over Low / Medium / High bands. */
export default function RiskGauge({ probability, color, loading }) {
  const p = probability == null ? null : Math.min(Math.max(probability, 0), 1);
  const [nx, ny] = p == null ? [CX, CY] : polar(p);

  return (
    <svg
      viewBox="0 0 200 118"
      className="w-full max-w-[260px]"
      role="img"
      aria-label={
        p == null ? "Risk gauge, no score yet" : `Risk gauge at ${(p * 100).toFixed(0)} percent`
      }
    >
      <path d={arcPath(0, RISK_THRESHOLDS.lowMax)} stroke="#10b981" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      <path d={arcPath(RISK_THRESHOLDS.lowMax, RISK_THRESHOLDS.mediumMax)} stroke="#f59e0b" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      <path d={arcPath(RISK_THRESHOLDS.mediumMax, 1)} stroke="#f43f5e" strokeOpacity="0.35" strokeWidth="14" fill="none" />
      {p != null && p > 0.002 && (
        <path d={arcPath(0, p)} stroke={color} strokeWidth="14" fill="none" strokeLinecap="round" className="transition-all duration-500" />
      )}
      {p != null && (
        <>
          <line x1={CX} y1={CY} x2={nx} y2={ny} stroke="#e2e8f0" strokeWidth="2.5" strokeLinecap="round" className="transition-all duration-500" />
          <circle cx={CX} cy={CY} r="5" fill="#e2e8f0" />
        </>
      )}
      <text x="14" y="116" fill="#64748b" fontSize="9">0%</text>
      <text x="172" y="116" fill="#64748b" fontSize="9">100%</text>
      {loading && (
        <text x={CX} y={CY - 30} fill="#94a3b8" fontSize="10" textAnchor="middle">updating...</text>
      )}
    </svg>
  );
}

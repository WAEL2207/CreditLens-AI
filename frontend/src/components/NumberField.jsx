import { useEffect, useState } from "react";
import { clamp } from "../lib/applicant";

/**
 * Numeric input that lets the user type freely (including "" or "-"),
 * commits valid numbers immediately, and clamps to limits on blur.
 */
export default function NumberField({
  id,
  value,
  onChange,
  limits,
  step = 1,
  prefix,
  suffix,
  className = "",
  ariaLabel,
}) {
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    setDraft(null);
  }, [value]);

  const shown = draft ?? String(value);

  return (
    <div
      className={`flex items-center rounded-lg border border-slate-700 bg-slate-950 focus-within:border-sky-400 focus-within:ring-1 focus-within:ring-sky-400/40 ${className}`}
    >
      {prefix && <span className="pl-2.5 text-xs text-slate-500">{prefix}</span>}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        aria-label={ariaLabel}
        min={limits?.min}
        max={limits?.max}
        step={step}
        value={shown}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          if (raw === "" || raw === "-") return;
          const num = Number(raw);
          if (!Number.isNaN(num) && (!limits || (num >= limits.min && num <= limits.max))) {
            onChange(limits?.integer ? Math.round(num) : num);
          }
        }}
        onBlur={() => {
          if (draft == null) return;
          const num = Number(draft);
          const safe =
            draft === "" || draft === "-" || Number.isNaN(num)
              ? value
              : limits
              ? clamp(num, limits)
              : num;
          setDraft(null);
          onChange(safe);
        }}
        className="w-full min-w-0 bg-transparent px-2.5 py-2 text-right font-mono text-sm text-white focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      {suffix && <span className="pr-2.5 text-xs text-slate-500">{suffix}</span>}
    </div>
  );
}

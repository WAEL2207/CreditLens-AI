import { CalendarClock, CopyCheck, CreditCard, RotateCcw, UserRound } from "lucide-react";
import {
  CURRENCY,
  FIELD_LIMITS,
  HISTORY_MONTHS,
  PAY_STATUS_OPTIONS,
  PRESETS,
  SELECT_FIELDS,
  formatMoney,
} from "../constants";
import { fillHistoryFromLatest } from "../lib/applicant";
import NumberField from "./NumberField";
import { Card, InfoTip } from "./ui";

const PRESET_TONES = {
  good: "bg-emerald-400",
  watch: "bg-amber-400",
  bad: "bg-rose-400",
};

function SectionTitle({ icon: Icon, step, title, hint }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500/15 text-xs font-bold text-sky-300">
        {step}
      </span>
      <Icon className="h-4 w-4 text-slate-400" aria-hidden="true" />
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {hint && <InfoTip text={hint} />}
    </div>
  );
}

function SelectField({ id, label, value, options, onChange, hint }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-400">
        {label}
        {hint && <InfoTip text={hint} />}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm text-white focus:border-sky-400 focus:outline-none focus:ring-1 focus:ring-sky-400/40"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function ApplicantForm({
  values,
  activePreset,
  excludedFeatures = [],
  onFieldChange,
  onReplaceValues,
  onPresetClick,
}) {
  const set = (key) => (val) => onFieldChange(key, val);
  const ignored = (key) => excludedFeatures.includes(key);
  const IGNORED_HINT =
    "The current model doesn't use this field. It's kept only to check that scores are fair across groups.";
  const limitSliderMax = Math.max(500000, values.LIMIT_BAL);

  return (
    <div className="space-y-5">
      {/* Quick-start examples */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Start from an example</h2>
          <span className="text-xs text-slate-500">or fill in the form below</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {PRESETS.map((preset) => {
            const selected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onPresetClick(preset)}
                className={`rounded-xl border px-3 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  selected
                    ? "border-sky-400/70 bg-sky-500/10"
                    : "border-slate-800 bg-slate-950/60 hover:border-slate-600"
                }`}
              >
                <span className="flex items-center gap-2 text-sm font-semibold text-white">
                  <span className={`h-2 w-2 rounded-full ${PRESET_TONES[preset.tone]}`} />
                  {preset.label}
                </span>
                <span className="mt-0.5 block text-xs text-slate-400">{preset.description}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card>
        <div className="space-y-6">
          {/* Step 1: client */}
          <section>
            <SectionTitle icon={UserRound} step={1} title="About the client" />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="field-AGE" className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                  Age
                  {ignored("AGE") && <InfoTip text={IGNORED_HINT} />}
                </label>
                <NumberField
                  id="field-AGE"
                  value={values.AGE}
                  onChange={set("AGE")}
                  limits={FIELD_LIMITS.AGE}
                  suffix="years"
                />
              </div>
              <SelectField
                id="field-EDUCATION"
                label="Education"
                value={values.EDUCATION}
                options={SELECT_FIELDS.EDUCATION}
                onChange={set("EDUCATION")}
              />
              <SelectField
                id="field-MARRIAGE"
                label="Marital status"
                value={values.MARRIAGE}
                options={SELECT_FIELDS.MARRIAGE}
                onChange={set("MARRIAGE")}
              />
              <SelectField
                id="field-SEX"
                label="Sex"
                value={values.SEX}
                options={SELECT_FIELDS.SEX}
                onChange={set("SEX")}
                hint={
                  ignored("SEX")
                    ? IGNORED_HINT
                    : "The model was trained with this field. Its fairness check is on the About the model page."
                }
              />
            </div>
          </section>

          {/* Step 2: credit line */}
          <section>
            <SectionTitle
              icon={CreditCard}
              step={2}
              title="Credit line"
              hint="The total credit limit granted on the card, in New Taiwan dollars (the dataset's currency)."
            />
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={10000}
                max={limitSliderMax}
                step={5000}
                value={values.LIMIT_BAL}
                onChange={(e) => onFieldChange("LIMIT_BAL", Number(e.target.value))}
                aria-label="Credit limit slider"
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-800"
              />
              <NumberField
                id="field-LIMIT_BAL"
                ariaLabel="Credit limit"
                value={values.LIMIT_BAL}
                onChange={set("LIMIT_BAL")}
                limits={FIELD_LIMITS.LIMIT_BAL}
                step={5000}
                prefix={CURRENCY}
                className="w-40"
              />
            </div>
          </section>

          {/* Step 3: six-month history */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionTitle
                icon={CalendarClock}
                step={3}
                title="Last 6 months"
                hint="For each statement month: how the client repaid, how much they owed, and how much they paid."
              />
              <button
                type="button"
                onClick={() => onReplaceValues(fillHistoryFromLatest(values))}
                className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white"
                title="Copy the latest month into all older months"
              >
                <CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Same as latest for all
              </button>
            </div>

            <div className="hidden grid-cols-[7rem_1fr_1fr_1fr] gap-2 px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
              <span>Month</span>
              <span>How they repaid</span>
              <span>Balance owed</span>
              <span>Amount paid</span>
            </div>

            <div className="space-y-2">
              {HISTORY_MONTHS.map((month, i) => {
                const late = values[month.pay] > 0;
                return (
                  <div
                    key={month.pay}
                    className={`grid grid-cols-2 gap-2 rounded-xl border p-2 sm:grid-cols-[7rem_1fr_1fr_1fr] sm:items-center ${
                      late ? "border-rose-500/30 bg-rose-500/5" : "border-slate-800 bg-slate-950/40"
                    }`}
                  >
                    <span className="col-span-2 text-xs font-medium text-slate-300 sm:col-span-1">
                      {month.label}
                      {i === 0 && <span className="ml-1 text-sky-400">•</span>}
                    </span>
                    <select
                      aria-label={`Repayment, ${month.label}`}
                      value={values[month.pay]}
                      onChange={(e) => onFieldChange(month.pay, Number(e.target.value))}
                      className={`col-span-2 rounded-lg border bg-slate-950 px-2 py-2 text-sm focus:border-sky-400 focus:outline-none sm:col-span-1 ${
                        late ? "border-rose-500/40 text-rose-200" : "border-slate-700 text-white"
                      }`}
                    >
                      {PAY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <NumberField
                      ariaLabel={`Balance owed, ${month.label}`}
                      value={values[month.bill]}
                      onChange={set(month.bill)}
                      limits={FIELD_LIMITS.BILL}
                      step={500}
                      prefix={CURRENCY}
                    />
                    <NumberField
                      ariaLabel={`Amount paid, ${month.label}`}
                      value={values[month.paid]}
                      onChange={set(month.paid)}
                      limits={FIELD_LIMITS.PAY_AMT}
                      step={500}
                      prefix={CURRENCY}
                    />
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Latest balance is {formatMoney(values.BILL_AMT1)} on a{" "}
              {formatMoney(values.LIMIT_BAL)} limit.
            </p>
          </section>

          <div className="flex justify-end border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => onPresetClick(PRESETS[1])}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset form
            </button>
          </div>
        </div>
      </Card>
    </div>
  );
}

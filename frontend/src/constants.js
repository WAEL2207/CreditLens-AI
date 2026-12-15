export const PRESETS = [
  {
    id: "low",
    label: "Low-Risk Prime Client",
    badge: "Prime",
    accent: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    values: {
      LIMIT_BAL: 350000,
      SEX: 2,
      EDUCATION: 1,
      MARRIAGE: 1,
      AGE: 36,
      PAY_0: -1,
      PAY_2: -1,
      PAY_3: -1,
      PAY_4: -1,
      PAY_5: -1,
      PAY_6: -1,
      BILL_AMT1: 8000,
      BILL_AMT2: 7500,
      BILL_AMT3: 7000,
      BILL_AMT4: 6500,
      BILL_AMT5: 6000,
      BILL_AMT6: 5500,
      PAY_AMT1: 8000,
      PAY_AMT2: 7500,
      PAY_AMT3: 7000,
      PAY_AMT4: 6500,
      PAY_AMT5: 6000,
      PAY_AMT6: 5500,
    },
  },
  {
    id: "medium",
    label: "Borderline Applicant",
    badge: "Watchlist",
    accent: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    values: {
      LIMIT_BAL: 60000,
      SEX: 2,
      EDUCATION: 2,
      MARRIAGE: 2,
      AGE: 29,
      PAY_0: 1,
      PAY_2: 2,
      PAY_3: 0,
      PAY_4: 0,
      PAY_5: 0,
      PAY_6: 0,
      BILL_AMT1: 51000,
      BILL_AMT2: 49000,
      BILL_AMT3: 47000,
      BILL_AMT4: 45000,
      BILL_AMT5: 43000,
      BILL_AMT6: 41000,
      PAY_AMT1: 1500,
      PAY_AMT2: 1000,
      PAY_AMT3: 1800,
      PAY_AMT4: 1800,
      PAY_AMT5: 1500,
      PAY_AMT6: 1500,
    },
  },
  {
    id: "high",
    label: "High-Risk Default Profile",
    badge: "High Risk",
    accent: "border-rose-500/40 bg-rose-500/10 text-rose-300",
    values: {
      LIMIT_BAL: 20000,
      SEX: 1,
      EDUCATION: 3,
      MARRIAGE: 2,
      AGE: 24,
      PAY_0: 3,
      PAY_2: 3,
      PAY_3: 2,
      PAY_4: 2,
      PAY_5: 2,
      PAY_6: 2,
      BILL_AMT1: 19500,
      BILL_AMT2: 19200,
      BILL_AMT3: 19000,
      BILL_AMT4: 18800,
      BILL_AMT5: 18500,
      BILL_AMT6: 18000,
      PAY_AMT1: 0,
      PAY_AMT2: 0,
      PAY_AMT3: 500,
      PAY_AMT4: 0,
      PAY_AMT5: 0,
      PAY_AMT6: 0,
    },
  },
];

export const SLIDER_CONTROLS = [
  {
    key: "LIMIT_BAL",
    label: "Credit Limit (LIMIT_BAL)",
    min: 10000,
    max: 500000,
    step: 5000,
    unit: "NT$",
    hint: "Total granted credit line",
    hardMin: 1000,
    hardMax: 5000000,
  },
  {
    key: "AGE",
    label: "Applicant Age (AGE)",
    min: 20,
    max: 75,
    step: 1,
    unit: "yrs",
    hint: "Borrower age in years",
    hardMin: 18,
    hardMax: 120,
    integer: true,
  },
  {
    key: "PAY_0",
    label: "Last Month Status (PAY_0)",
    min: -2,
    max: 8,
    step: 1,
    unit: "status",
    hint: "-2/-1: paid duly, 0: revolving, 1–8: months delayed",
    hardMin: -2,
    hardMax: 8,
    integer: true,
  },
  {
    key: "PAY_2",
    label: "Prior Month Status (PAY_2)",
    min: -2,
    max: 8,
    step: 1,
    unit: "status",
    hint: "2-month prior repayment status (-2 to 8)",
    hardMin: -2,
    hardMax: 8,
    integer: true,
  },
  {
    key: "BILL_AMT1",
    label: "Current Statement (BILL_AMT1)",
    min: -5000,
    max: 300000,
    step: 500,
    unit: "NT$",
    hint: "Most recent monthly statement balance",
    hardMin: -500000,
    hardMax: 5000000,
  },
  {
    key: "PAY_AMT1",
    label: "Last Payment (PAY_AMT1)",
    min: 0,
    max: 150000,
    step: 500,
    unit: "NT$",
    hint: "Amount paid on most recent statement",
    hardMin: 0,
    hardMax: 5000000,
  },
];

export const DEMOGRAPHIC_SELECTS = [
  {
    key: "SEX",
    label: "Sex (SEX)",
    options: [
      { value: 1, label: "1 — Male" },
      { value: 2, label: "2 — Female" },
    ],
  },
  {
    key: "EDUCATION",
    label: "Education (EDUCATION)",
    options: [
      { value: 1, label: "1 — Graduate School" },
      { value: 2, label: "2 — University" },
      { value: 3, label: "3 — High School" },
      { value: 4, label: "4 — Others" },
    ],
  },
  {
    key: "MARRIAGE",
    label: "Marital Status (MARRIAGE)",
    options: [
      { value: 1, label: "1 — Married" },
      { value: 2, label: "2 — Single" },
      { value: 3, label: "3 — Others" },
    ],
  },
];

export const HISTORICAL_PAY_KEYS = ["PAY_3", "PAY_4", "PAY_5", "PAY_6"];
export const HISTORICAL_BILL_KEYS = [
  "BILL_AMT2",
  "BILL_AMT3",
  "BILL_AMT4",
  "BILL_AMT5",
  "BILL_AMT6",
];
export const HISTORICAL_PAY_AMT_KEYS = [
  "PAY_AMT2",
  "PAY_AMT3",
  "PAY_AMT4",
  "PAY_AMT5",
  "PAY_AMT6",
];

export const DRIFT_SCENARIOS = [
  {
    id: "healthy",
    label: "Healthy",
    description: "In-distribution sample with tiny Gaussian jitter",
  },
  {
    id: "moderate",
    label: "Moderate",
    description: "25% credit limit contraction + rising short-term delays",
  },
  {
    id: "severe",
    label: "Severe",
    description: "Macroeconomic downturn across limits, bills, and delays",
  },
];

export const RISK_TIER_STYLES = {
  Low: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    bar: "bg-emerald-500",
    text: "text-emerald-400",
  },
  Medium: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    bar: "bg-amber-500",
    text: "text-amber-400",
  },
  High: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/40",
    bar: "bg-rose-500",
    text: "text-rose-400",
  },
};

export function formatPayStatus(val) {
  if (val <= -1) return `${val} (Paid duly)`;
  if (val === 0) return "0 (Revolving)";
  return `+${val} mo delay`;
}

export function formatDriftScore(score) {
  if (score === 0) return "0.0000";
  if (Math.abs(score) < 0.0001) return score.toExponential(2);
  return score.toFixed(4);
}

export function formatMean(value) {
  if (Math.abs(value) >= 100) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  }
  return value.toFixed(3);
}

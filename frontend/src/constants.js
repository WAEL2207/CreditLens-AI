// ---------------------------------------------------------------------------
// Applicant presets (full 23-field UCI profiles)
// ---------------------------------------------------------------------------

export const PRESETS = [
  {
    id: "low",
    label: "Reliable client",
    description: "High limit, always pays in full",
    tone: "good",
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
    label: "Borderline client",
    description: "Near the limit, recent late payments",
    tone: "watch",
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
    label: "High-risk client",
    description: "Maxed out, months behind on payments",
    tone: "bad",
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

// ---------------------------------------------------------------------------
// Form field definitions
// ---------------------------------------------------------------------------

export const CURRENCY = "NT$";

export const RAW_FIELD_KEYS = Object.keys(PRESETS[0].values);

export const FIELD_LIMITS = {
  LIMIT_BAL: { min: 1000, max: 5000000 },
  AGE: { min: 18, max: 120, integer: true },
  PAY: { min: -2, max: 8, integer: true },
  BILL: { min: -500000, max: 5000000 },
  PAY_AMT: { min: 0, max: 5000000 },
};

export const PAY_STATUS_OPTIONS = [
  { value: -2, label: "No card use", short: "No use" },
  { value: -1, label: "Paid in full", short: "Paid in full" },
  { value: 0, label: "Paid minimum (on time)", short: "Paid minimum" },
  { value: 1, label: "1 month late", short: "1 mo late" },
  { value: 2, label: "2 months late", short: "2 mo late" },
  { value: 3, label: "3 months late", short: "3 mo late" },
  { value: 4, label: "4 months late", short: "4 mo late" },
  { value: 5, label: "5 months late", short: "5 mo late" },
  { value: 6, label: "6 months late", short: "6 mo late" },
  { value: 7, label: "7 months late", short: "7 mo late" },
  { value: 8, label: "8+ months late", short: "8+ mo late" },
];

export const SELECT_FIELDS = {
  SEX: [
    { value: 1, label: "Male" },
    { value: 2, label: "Female" },
  ],
  EDUCATION: [
    { value: 1, label: "Graduate school" },
    { value: 2, label: "University" },
    { value: 3, label: "High school" },
    { value: 4, label: "Other" },
  ],
  MARRIAGE: [
    { value: 1, label: "Married" },
    { value: 2, label: "Single" },
    { value: 3, label: "Other" },
  ],
};

// Six statement months, newest first. Index i maps to PAY_x / BILL_AMTi+1 / PAY_AMTi+1.
export const HISTORY_MONTHS = [
  { label: "Latest month", pay: "PAY_0", bill: "BILL_AMT1", paid: "PAY_AMT1" },
  { label: "1 month ago", pay: "PAY_2", bill: "BILL_AMT2", paid: "PAY_AMT2" },
  { label: "2 months ago", pay: "PAY_3", bill: "BILL_AMT3", paid: "PAY_AMT3" },
  { label: "3 months ago", pay: "PAY_4", bill: "BILL_AMT4", paid: "PAY_AMT4" },
  { label: "4 months ago", pay: "PAY_5", bill: "BILL_AMT5", paid: "PAY_AMT5" },
  { label: "5 months ago", pay: "PAY_6", bill: "BILL_AMT6", paid: "PAY_AMT6" },
];

// ---------------------------------------------------------------------------
// Plain-language feature dictionary (raw + engineered)
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  "latest month",
  "1 month ago",
  "2 months ago",
  "3 months ago",
  "4 months ago",
  "5 months ago",
];

export const FEATURE_INFO = {
  LIMIT_BAL: {
    label: "Credit limit",
    description: "Total credit line granted to the client.",
    kind: "money",
  },
  SEX: { label: "Sex", description: "Demographic field (1 = male, 2 = female).", kind: "category" },
  EDUCATION: {
    label: "Education",
    description: "Highest education level (1 = graduate, 2 = university, 3 = high school, 4 = other).",
    kind: "category",
  },
  MARRIAGE: {
    label: "Marital status",
    description: "1 = married, 2 = single, 3 = other.",
    kind: "category",
  },
  AGE: { label: "Age", description: "Client age in years.", kind: "years" },
  UTILIZATION_RATIO: {
    label: "Credit used (latest)",
    description: "Latest statement balance divided by the credit limit.",
    kind: "percent",
  },
  AVG_UTILIZATION_6M: {
    label: "Credit used (6-month avg)",
    description: "Average statement balance over 6 months divided by the credit limit.",
    kind: "percent",
  },
  AVG_PAY_DELAY: {
    label: "Average payment delay",
    description: "Average repayment status over 6 months (above 0 means late on average).",
    kind: "number",
  },
  MAX_PAY_DELAY: {
    label: "Worst payment delay",
    description: "The worst repayment status in the last 6 months, in months late.",
    kind: "months",
  },
  DELINQUENT_MONTHS: {
    label: "Months paid late",
    description: "How many of the last 6 months had a late payment.",
    kind: "count",
  },
  PAY_TO_BILL_RATIO: {
    label: "Share of bill repaid",
    description: "Latest payment divided by the latest statement balance.",
    kind: "percent",
  },
  BILL_TREND: {
    label: "Balance trend (6 months)",
    description: "Change in statement balance over 6 months, relative to the credit limit.",
    kind: "percent",
  },
};

["PAY_0", "PAY_2", "PAY_3", "PAY_4", "PAY_5", "PAY_6"].forEach((key, i) => {
  FEATURE_INFO[key] = {
    label: `Repayment status, ${MONTH_NAMES[i]}`,
    description: "-2 no use, -1 paid in full, 0 paid minimum, 1-8 months late.",
    kind: "payStatus",
  };
});
for (let i = 1; i <= 6; i += 1) {
  FEATURE_INFO[`BILL_AMT${i}`] = {
    label: `Statement balance, ${MONTH_NAMES[i - 1]}`,
    description: "Amount owed on that month's statement.",
    kind: "money",
  };
  FEATURE_INFO[`PAY_AMT${i}`] = {
    label: `Amount paid, ${MONTH_NAMES[i - 1]}`,
    description: "Amount the client paid that month.",
    kind: "money",
  };
}

export function featureLabel(key) {
  return FEATURE_INFO[key]?.label ?? key;
}

export function formatMoney(value) {
  const num = Number(value) || 0;
  return `${CURRENCY} ${Math.round(num).toLocaleString()}`;
}

export function payStatusLabel(value) {
  const match = PAY_STATUS_OPTIONS.find((opt) => opt.value === Math.round(value));
  return match ? match.label : String(value);
}

export function formatFeatureValue(key, value) {
  const kind = FEATURE_INFO[key]?.kind;
  const num = Number(value);
  switch (kind) {
    case "money":
      return formatMoney(num);
    case "percent":
      return `${(num * 100).toFixed(0)}%`;
    case "years":
      return `${Math.round(num)} yrs`;
    case "months":
      return num <= 0 ? "Never late" : `${Math.round(num)} mo late`;
    case "count":
      return `${Math.round(num)} of 6`;
    case "payStatus":
      return payStatusLabel(num);
    case "category": {
      const opts = SELECT_FIELDS[key];
      return opts?.find((o) => o.value === Math.round(num))?.label ?? String(num);
    }
    default:
      return num.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
}

// ---------------------------------------------------------------------------
// Risk tiers & decisions
// ---------------------------------------------------------------------------

export const RISK_THRESHOLDS = { lowMax: 0.25, mediumMax: 0.55 };

export const RISK_TIERS = {
  Low: {
    title: "Low risk",
    decision: "Likely approve",
    advice: "The client's profile looks healthy. Standard terms are appropriate.",
    color: "#10b981",
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
    text: "text-emerald-300",
    ring: "border-emerald-500/40",
  },
  Medium: {
    title: "Medium risk",
    decision: "Review manually",
    advice:
      "Some warning signs. Consider a lower limit, closer monitoring, or asking for more information.",
    color: "#f59e0b",
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/40",
    text: "text-amber-300",
    ring: "border-amber-500/40",
  },
  High: {
    title: "High risk",
    decision: "Likely decline",
    advice:
      "Strong signs of repayment trouble. Decline, or only proceed with strict conditions.",
    color: "#f43f5e",
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/40",
    text: "text-rose-300",
    ring: "border-rose-500/40",
  },
};

// ---------------------------------------------------------------------------
// Drift monitoring
// ---------------------------------------------------------------------------

export const DRIFT_SCENARIOS = [
  {
    id: "healthy",
    label: "Normal month",
    description: "New clients look just like the training data, with tiny random noise.",
  },
  {
    id: "moderate",
    label: "Tightening",
    description: "Credit limits cut by 25%, balances up 30%, more recent late payments.",
  },
  {
    id: "severe",
    label: "Downturn",
    description: "Limits halved, balances up 60%, payments down 55%, delays across all months.",
  },
];

export const CSV_MIN_ROWS = 20;
export const CSV_MAX_ROWS = 5000;

export function formatDriftScore(score) {
  if (score === 0) return "0.0000";
  if (Math.abs(score) < 0.0001) return score.toExponential(2);
  return score.toFixed(4);
}

export function formatMean(value) {
  if (Math.abs(value) >= 100) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  }
  return value.toFixed(2);
}

export function describeStatTest(name = "") {
  const lower = name.toLowerCase();
  if (lower.includes("ks") || lower.includes("k-s")) {
    return "K-S test (numbers)";
  }
  if (lower.includes("jensen")) {
    return "Jensen-Shannon (categories)";
  }
  return name;
}

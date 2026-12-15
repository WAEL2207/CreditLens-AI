import { RAW_FIELD_KEYS } from "../constants";

/** Split one CSV line, honoring double-quoted cells. */
function splitLine(line, delimiter) {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

/**
 * Parse a CSV of raw applicant records into API payload objects.
 * Returns { records, errors }. Column names are matched case-insensitively,
 * and PAY_1 is accepted as an alias for PAY_0.
 */
export function parseApplicantCsv(text) {
  const lines = text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
  if (lines.length < 2) {
    return { records: [], errors: ["The file needs a header row and at least one data row."] };
  }

  const delimiter = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const header = splitLine(lines[0], delimiter).map((h) =>
    h.toUpperCase() === "PAY_1" ? "PAY_0" : h.toUpperCase()
  );
  const missing = RAW_FIELD_KEYS.filter((key) => !header.includes(key));
  if (missing.length > 0) {
    return {
      records: [],
      errors: [`Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}`],
    };
  }

  const indexOf = Object.fromEntries(RAW_FIELD_KEYS.map((key) => [key, header.indexOf(key)]));
  const records = [];
  const errors = [];
  for (let row = 1; row < lines.length; row += 1) {
    const cells = splitLine(lines[row], delimiter);
    const record = {};
    let bad = null;
    for (const key of RAW_FIELD_KEYS) {
      const value = Number(cells[indexOf[key]]);
      if (cells[indexOf[key]] === undefined || cells[indexOf[key]] === "" || Number.isNaN(value)) {
        bad = key;
        break;
      }
      record[key] = value;
    }
    if (bad) {
      if (errors.length < 5) errors.push(`Row ${row + 1}: "${bad}" is empty or not a number.`);
      continue;
    }
    records.push(record);
  }
  return { records, errors };
}

export function buildTemplateCsv(sampleRows) {
  const header = RAW_FIELD_KEYS.join(",");
  const rows = sampleRows.map((values) => RAW_FIELD_KEYS.map((key) => values[key]).join(","));
  return [header, ...rows].join("\n");
}

export function downloadText(filename, text, mime = "text/csv") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

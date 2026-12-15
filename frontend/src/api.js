const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const DEFAULT_TIMEOUT_MS = 15000;

async function requestJson(path, options = {}) {
  const { signal: externalSignal, timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchOptions } =
    options;

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timerId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchOptions,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(fetchOptions.headers || {}),
      },
    });

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const errorBody = await response.json();
        if (errorBody?.detail) {
          if (typeof errorBody.detail === "string") {
            message = errorBody.detail;
          } else if (Array.isArray(errorBody.detail)) {
            message = errorBody.detail
              .map((err) => `${err.loc?.slice(1).join(".") || "field"}: ${err.msg}`)
              .join("; ");
          } else {
            message = JSON.stringify(errorBody.detail);
          }
        }
      } catch {
        // Fall back to status-based message when response body is not JSON.
      }
      throw new Error(message);
    }

    return response.json();
  } catch (err) {
    if (err?.name === "AbortError") {
      if (timedOut) {
        throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`);
      }
      throw err;
    }
    throw err;
  } finally {
    clearTimeout(timerId);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function getHealth(options = {}) {
  return requestJson("/health", { timeoutMs: 8000, ...options });
}

export function predictRisk(applicantPayload, options = {}) {
  return requestJson("/predict", {
    method: "POST",
    body: JSON.stringify(applicantPayload),
    ...options,
  });
}

export function getDriftSummary(
  scenario = "moderate",
  { refresh = false, signal } = {}
) {
  const params = new URLSearchParams({ scenario });
  if (refresh) {
    params.set("refresh", "true");
  }
  return requestJson(`/drift-summary?${params.toString()}`, {
    signal,
    timeoutMs: 25000,
  });
}

export function analyzeDriftBatch(records, { signal } = {}) {
  return requestJson("/drift-analyze", {
    method: "POST",
    body: JSON.stringify({ records }),
    signal,
    timeoutMs: 60000,
  });
}

export { API_BASE_URL };

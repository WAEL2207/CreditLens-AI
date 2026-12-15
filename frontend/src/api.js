const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

async function requestJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const errorBody = await response.json();
      if (errorBody?.detail) {
        message =
          typeof errorBody.detail === "string"
            ? errorBody.detail
            : JSON.stringify(errorBody.detail);
      }
    } catch {
      // Fall back to status-based message when response body is not JSON.
    }
    throw new Error(message);
  }

  return response.json();
}

export function getHealth() {
  return requestJson("/health");
}

export function predictRisk(applicantPayload) {
  return requestJson("/predict", {
    method: "POST",
    body: JSON.stringify(applicantPayload),
  });
}

export function getDriftSummary(scenario = "moderate") {
  const params = new URLSearchParams({ scenario });
  return requestJson(`/drift-summary?${params.toString()}`);
}

export { API_BASE_URL };

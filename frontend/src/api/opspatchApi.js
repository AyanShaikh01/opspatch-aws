const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export async function analyzeConfig({ filename, inputType, content }) {
  if (!API_BASE_URL) {
    throw new Error(
      "VITE_API_URL is not configured. Add it to frontend/.env or AWS Amplify environment variables."
    );
  }

  const response = await fetch(`${API_BASE_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename, inputType, content }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request failed with HTTP ${response.status}`
    );
  }
  return data;
}

export async function fetchIncidents(limit = 25) {
  if (!API_BASE_URL) {
    throw new Error("VITE_API_URL is not configured.");
  }

  const response = await fetch(`${API_BASE_URL}/incidents?limit=${limit}`, {
    method: "GET",
    headers: { Accept: "application/json" },
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Failed to load incidents (HTTP ${response.status})`
    );
  }
  return Array.isArray(data.incidents) ? data.incidents : [];
}

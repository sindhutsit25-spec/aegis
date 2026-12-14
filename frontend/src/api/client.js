const API_BASE = '/api/v1';

export function getStoredToken() {
  return localStorage.getItem('aegis_token');
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('aegis_token', token);
  } else {
    localStorage.removeItem('aegis_token');
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }

  if (!response.ok) {
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map((d) => d.msg || JSON.stringify(d)).join('; ')
      : detail ||
        (response.status >= 500
          ? 'Backend server error (HTTP 500). Ensure FastAPI is running on http://127.0.0.1:8000.'
          : `Request failed (${response.status})`);
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

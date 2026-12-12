import axios from 'axios';

export const TOKEN_KEY = 'srtd.token';

/** The single Axios instance used by the whole app. */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 20000,
});

let handlers = {
  onUnauthorized: () => {},
  onError: () => {},
};

/** AuthContext / NotificationContext register their callbacks here. */
export function registerApiHandlers(next) {
  handlers = { ...handlers, ...next };
}

// Request interceptor: attach the JWT.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor: log out on 401, toast on 403 / 409 / 429 / 5xx / network errors.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthCall = url.includes('/auth/login') || url.includes('/auth/register');
    if (status === 401 && !isAuthCall) {
      handlers.onUnauthorized(getErrorMessage(error));
    } else if (!error.config?.silent && (!error.response || status === 403 || status === 409 || status === 429 || status >= 500)) {
      handlers.onError(getErrorMessage(error));
    }
    return Promise.reject(error);
  },
);

/** Turns the API's standard error body into one readable sentence. */
export function getErrorMessage(error) {
  if (!error?.response) {
    return error?.code === 'ECONNABORTED'
      ? 'The server took too long to respond. Try again.'
      : 'Cannot reach the server. Check that the API is running and try again.';
  }
  const { status, data } = error.response;
  const message = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
  if (status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (status >= 500) return 'The server hit an unexpected problem. Try again in a moment.';
  return message || error.message || 'Something went wrong';
}

/**
 * Maps server validation messages back onto form fields.
 * "title must be 5 to 120 characters" -> { title: '...' }
 * "indicators.0.value: Phone number ..." -> { 'indicators.0.value': '...' }
 */
export function getFieldErrors(error) {
  const messages = error?.response?.data?.message;
  if (error?.response?.status !== 400 || !messages) return {};
  const list = Array.isArray(messages) ? messages : [messages];
  const fields = {};
  for (const raw of list) {
    const colon = raw.match(/^([\w.]+):\s*(.+)$/);
    if (colon) {
      fields[colon[1]] = colon[2];
      continue;
    }
    const property = raw.match(/^property (\w+) should not exist/);
    if (property) {
      fields._form = raw;
      continue;
    }
    const [first] = raw.split(' ');
    if (/^[\w.]+$/.test(first)) {
      const sentence = raw.charAt(0).toUpperCase() + raw.slice(1);
      fields[first] = fields[first] ?? sentence;
    }
  }
  return fields;
}

export default api;

import { API_BASE_URL } from "./config";
import { session } from "./session";

export class ApiError extends Error {
  constructor(status, message, body = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

function messageFrom(data, status) {
  const d = data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) return d.map((e) => `${(e.loc || []).slice(1).join(".")}: ${e.msg}`).join("; ");
  return `Xəta (${status})`;
}

async function request(path, { method = "GET", body, auth = true, signal } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = session.get()?.token;
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (e) {
    if (e?.name === "AbortError") throw e;
    throw new ApiError(0, "Serverə qoşulmaq alınmadı. API yenicə oyanırsa, bir neçə saniyə sonra yenidən cəhd edin.");
  }

  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* JSON olmayan cavab */
  }

  if (!res.ok) {
    if (res.status === 401 && auth && token) session.expire();
    throw new ApiError(res.status, messageFrom(data, res.status), data);
  }
  return data;
}

export const api = {
  // Store
  login: (username, password) => request("/api/auth/login", { method: "POST", body: { username, password }, auth: false }),
  profile: (id, signal) => request(`/api/users/${id}/profile`, { signal }),
  products: ({ signal } = {}) => request("/api/products", { auth: false, signal }),
  createOrder: (payload) => request("/api/orders", { method: "POST", body: payload }),
  orders: (userId, signal) => request(`/api/orders?user_id=${userId}`, { signal }),
  cancelOrder: (id) => request(`/api/orders/${id}/cancel`, { method: "PUT" }),

  // Bank
  cards: (userId, signal) => request(`/api/bank/cards?user_id=${userId}`, { signal }),
  blockCard: (id) => request(`/api/bank/cards/${id}/block`, { method: "PUT" }),
  unblockCard: (id) => request(`/api/bank/cards/${id}/unblock`, { method: "PUT" }),
  lookupCard: (number, signal) => request(`/api/bank/cards/lookup?card_number=${number}`, { signal }),
  quote: (payload) => request("/api/bank/transfers/quote", { method: "POST", body: payload }),
  transfer: (payload) => request("/api/bank/transfers", { method: "POST", body: payload }),
  transfers: (userId, signal) => request(`/api/bank/transfers?user_id=${userId}`, { signal }),

  // Arena
  employees: (params, signal) => {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== "" && v !== undefined && v !== null)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    return request(`/api/arena/employees?${qs}`, { auth: false, signal });
  },
  createJob: (payload) => request("/api/arena/jobs", { method: "POST", body: payload }),
  jobs: (userId, signal) => request(`/api/arena/jobs?user_id=${userId}`, { signal }),
  job: (id, signal) => request(`/api/arena/jobs/${id}`, { signal }),
  cancelJob: (id) => request(`/api/arena/jobs/${id}/cancel`, { method: "POST" }),
  otpSend: () => request("/api/arena/otp/send", { method: "POST" }),
  otpStatus: (signal) => request("/api/arena/otp/status", { signal }),
  otpVerify: (code) => request("/api/arena/otp/verify", { method: "POST", body: { code } }),
};

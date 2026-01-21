const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:4000/api";

function buildQuery(params = {}) {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const s = String(v).trim();
    if (!s || s === "undefined" || s === "null") continue;
    usp.set(k, s);
  }
  const qs = usp.toString();
  return qs ? `?${qs}` : "";
}

export function setToken(token) {
  if (token) localStorage.setItem("token", token);
  else localStorage.removeItem("token");
}

export function getToken() {
  return localStorage.getItem("token");
}

async function apiFetch(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
  return json;
}

export const api = {
  login: (username, password) => apiFetch("/auth/login", { method: "POST", body: { username, password }, auth: false }),
  me: () => apiFetch("/auth/me"),

  items: () => apiFetch("/master/items"),
  createItem: (payload) => apiFetch("/master/items", { method: "POST", body: payload }),
  updateItem: (id, payload) => apiFetch(`/master/items/${id}`, { method: "PUT", body: payload }),

  warehouses: () => apiFetch("/master/warehouses"),
  createWarehouse: (payload) => apiFetch("/master/warehouses", { method: "POST", body: payload }),
  updateWarehouse: (id, payload) => apiFetch(`/master/warehouses/${id}`, { method: "PUT", body: payload }),

  minStock: () => apiFetch("/master/min-stock"),
  upsertMinStock: (payload) => apiFetch("/master/min-stock", { method: "POST", body: payload }),

  locations: (warehouseId) => {
    return apiFetch(`/master/locations${buildQuery({ warehouse_id: warehouseId })}`);
  },
  createLocation: (payload) => apiFetch("/master/locations", { method: "POST", body: payload }),
  updateLocation: (id, payload) => apiFetch(`/master/locations/${id}`, { method: "PUT", body: payload }),

  txList: (type) => apiFetch(`/tx/${type}`),
  txGet: (type, id) => apiFetch(`/tx/${type}/${id}`),
  txCreate: (type, payload) => apiFetch(`/tx/${type}`, { method: "POST", body: payload }),
  txUpdate: (type, id, payload) => apiFetch(`/tx/${type}/${id}`, { method: "PUT", body: payload }),
  txAction: (type, id, action, payload) => apiFetch(`/tx/${type}/${id}/${action}`, { method: "POST", body: payload }),

  stockOverview: (params = {}) => {
    return apiFetch(`/inventory/stock-overview${buildQuery(params)}`);
  },
  fifoSuggestion: (itemId, warehouseId, locationId) =>
    apiFetch(
      `/inventory/fifo-suggestion${buildQuery({
        item_id: itemId,
        warehouse_id: warehouseId,
        location_id: locationId
      })}`
    ),
  itemLedger: (itemId) => apiFetch(`/inventory/item-ledger/${itemId}`),

  notificationsSummary: () => apiFetch("/notifications/summary"),
  pendingApprovals: () => apiFetch("/notifications/pending-approvals"),
  readyToPost: () => apiFetch("/notifications/ready-to-post"),

  reportStock: (params = {}) => {
    return apiFetch(`/reports/stock${buildQuery(params)}`);
  },
  reportMutation: (from, to, params = {}) => {
    return apiFetch(`/reports/mutation${buildQuery({ from, to, ...params })}`);
  },
  reportYield: (from, to, params = {}) => {
    return apiFetch(`/reports/yield${buildQuery({ from, to, ...params })}`);
  },

  exportStockCsv: (params = {}) => {
    return `${API_BASE}/reports/export/stock.csv${buildQuery(params)}`;
  },
  exportMutationCsv: (params = {}) => {
    return `${API_BASE}/reports/export/mutation.csv${buildQuery(params)}`;
  },
  exportYieldCsv: (params = {}) => {
    return `${API_BASE}/reports/export/yield.csv${buildQuery(params)}`;
  },

  users: () => apiFetch("/system/users"),
  createUser: (payload) => apiFetch("/system/users", { method: "POST", body: payload }),
  updateUser: (id, payload) => apiFetch(`/system/users/${id}`, { method: "PUT", body: payload }),
  audit: () => apiFetch("/system/audit")
};

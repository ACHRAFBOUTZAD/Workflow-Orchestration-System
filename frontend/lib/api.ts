import type {
  AgentWorkload,
  AnalyticsData,
  Order,
  OrderEvent,
  SimulatorConfig,
  Workflow,
} from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8001";
export const WS_URL = API_URL.replace(/^http/, "ws") + "/ws";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const detail = body?.detail;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  workflows: () => request<Workflow[]>("/api/workflows"),
  saveWorkflow: (id: number, payload: unknown) =>
    request<Workflow>(`/api/workflows/${id}`, { method: "PUT", body: JSON.stringify(payload) }),

  orders: (includeClosed = false) =>
    request<Order[]>(`/api/orders?include_closed=${includeClosed}`),
  createOrder: (payload: unknown) =>
    request<Order>("/api/orders", { method: "POST", body: JSON.stringify(payload) }),
  transition: (orderId: number, toStateId: number) =>
    request<Order>(`/api/orders/${orderId}/transition`, {
      method: "POST",
      body: JSON.stringify({ to_state_id: toStateId, actor_name: "operator" }),
    }),
  assign: (orderId: number, userId: number | null) =>
    request<Order>(`/api/orders/${orderId}/assign`, {
      method: "POST",
      body: JSON.stringify({ user_id: userId }),
    }),
  orderEvents: (orderId: number) => request<OrderEvent[]>(`/api/orders/${orderId}/events`),

  agents: () => request<AgentWorkload[]>("/api/agents"),
  analytics: () => request<AnalyticsData>("/api/analytics"),

  simulator: () => request<SimulatorConfig>("/api/simulator"),
  setSimulator: (config: SimulatorConfig) =>
    request<SimulatorConfig>("/api/simulator", { method: "POST", body: JSON.stringify(config) }),
};

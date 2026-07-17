export interface WorkflowState {
  id: number;
  key: string;
  label: string;
  position: number;
  color: string;
  sla_minutes: number | null;
  is_initial: boolean;
  is_terminal: boolean;
}

export interface WorkflowTransition {
  id: number;
  from_state_id: number;
  to_state_id: number;
}

export interface Workflow {
  id: number;
  name: string;
  order_type: string;
  assignment_strategy: string;
  is_active: boolean;
  states: WorkflowState[];
  transitions: WorkflowTransition[];
}

export interface User {
  id: number;
  name: string;
  role: string;
  capacity: number;
  is_active: boolean;
}

export interface AgentWorkload extends User {
  open_orders: number;
}

export interface Order {
  id: number;
  ref_code: string;
  workflow_id: number;
  current_state_id: number;
  assigned_to_id: number | null;
  customer_name: string;
  total_amount: number;
  priority: "normal" | "high" | "urgent";
  items_summary: string;
  created_at: string;
  state_entered_at: string;
  sla_deadline: string | null;
  sla_breached: boolean;
  is_closed: boolean;
  current_state: WorkflowState;
  assignee: User | null;
}

export interface OrderEvent {
  id: number;
  event_type: string;
  from_state_key: string | null;
  to_state_key: string | null;
  actor_name: string | null;
  note: string | null;
  duration_seconds: number | null;
  created_at: string;
}

export interface SimulatorConfig {
  enabled: boolean;
  orders_per_minute: number;
  auto_advance: boolean;
}

export interface AnalyticsData {
  summary: {
    open_orders: number;
    closed_orders: number;
    orders_24h: number;
    avg_cycle_minutes: number | null;
    sla_breached_total: number;
    sla_breach_rate: number;
  };
  state_durations: {
    state_key: string;
    state_label: string;
    color: string;
    position: number;
    avg_minutes: number;
    transitions: number;
  }[];
  throughput: { hour: string; created: number; closed: number }[];
  agent_performance: { name: string; open: number; closed: number; breaches: number }[];
}

export type WsMessage =
  | { type: "order.created"; payload: Order }
  | { type: "order.updated"; payload: Order }
  | { type: "order.sla_breach"; payload: Order };

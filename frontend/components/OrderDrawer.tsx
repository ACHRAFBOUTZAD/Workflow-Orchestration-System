"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AgentWorkload, Order, OrderEvent, Workflow } from "@/lib/types";
import { SlaChip } from "./SlaChip";

const eventIcons: Record<string, string> = {
  created: "●",
  transition: "→",
  assigned: "◆",
  sla_breach: "⚠",
};

export function OrderDrawer({
  order,
  workflow,
  now,
  onClose,
  onChanged,
}: {
  order: Order;
  workflow: Workflow;
  now: number;
  onClose: () => void;
  onChanged: (order: Order) => void;
}) {
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [agents, setAgents] = useState<AgentWorkload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.orderEvents(order.id).then(setEvents).catch(() => {});
    api.agents().then(setAgents).catch(() => {});
  }, [order.id, order.current_state_id, order.assigned_to_id, order.sla_breached]);

  const stateById = new Map(workflow.states.map((s) => [s.id, s]));
  const nextStates = workflow.transitions
    .filter((t) => t.from_state_id === order.current_state_id)
    .map((t) => stateById.get(t.to_state_id)!)
    .filter(Boolean);

  const act = async (fn: () => Promise<Order>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-edge bg-surface p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="font-mono text-sm text-muted">{order.ref_code}</div>
            <h2 className="text-lg font-semibold">{order.customer_name}</h2>
          </div>
          <button onClick={onClose} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-foreground">
            ✕
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span
            className="rounded-full px-2.5 py-0.5 text-xs font-medium"
            style={{ backgroundColor: `${order.current_state.color}26`, color: order.current_state.color }}
          >
            {order.current_state.label}
          </span>
          <SlaChip order={order} now={now} />
          {order.is_closed && (
            <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs text-muted">closed</span>
          )}
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-edge bg-surface-2/50 p-3 text-sm">
          <dt className="text-muted">Items</dt>
          <dd>{order.items_summary || "—"}</dd>
          <dt className="text-muted">Total</dt>
          <dd>${order.total_amount.toFixed(2)}</dd>
          <dt className="text-muted">Priority</dt>
          <dd className="capitalize">{order.priority}</dd>
          <dt className="text-muted">Created</dt>
          <dd>{new Date(order.created_at).toLocaleString()}</dd>
        </dl>

        {!order.is_closed && (
          <>
            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Move to</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {nextStates.length === 0 && <span className="text-sm text-muted">No transitions available.</span>}
              {nextStates.map((state) => (
                <button
                  key={state.id}
                  disabled={busy}
                  onClick={() => act(() => api.transition(order.id, state.id))}
                  className="rounded-md border px-3 py-1.5 text-sm transition-colors hover:brightness-125 disabled:opacity-50"
                  style={{ borderColor: `${state.color}66`, color: state.color, backgroundColor: `${state.color}14` }}
                >
                  {state.label} →
                </button>
              ))}
            </div>

            <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">Assignee</h3>
            <select
              className="mt-2 w-full rounded-md border border-edge bg-surface-2 px-3 py-2 text-sm"
              value={order.assigned_to_id ?? ""}
              disabled={busy}
              onChange={(e) =>
                act(() => api.assign(order.id, e.target.value === "" ? null : Number(e.target.value)))
              }
            >
              <option value="">Unassigned</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.open_orders}/{a.capacity})
                </option>
              ))}
            </select>
          </>
        )}

        {error && (
          <p className="mt-3 rounded-md border border-red-500/40 bg-red-500/10 p-2 text-sm text-red-300">{error}</p>
        )}

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-muted">History</h3>
        <ol className="mt-2 space-y-2 text-sm">
          {events.map((event) => (
            <li key={event.id} className="flex gap-2 rounded-md border border-edge bg-surface-2/40 p-2">
              <span className={event.event_type === "sla_breach" ? "text-red-400" : "text-accent"}>
                {eventIcons[event.event_type] ?? "•"}
              </span>
              <div className="min-w-0 flex-1">
                <div>
                  {event.event_type === "transition" && (
                    <>
                      <span className="text-muted">{event.from_state_key}</span> →{" "}
                      <span>{event.to_state_key}</span>
                      {event.duration_seconds != null && (
                        <span className="text-muted"> · {(event.duration_seconds / 60).toFixed(1)}m in state</span>
                      )}
                    </>
                  )}
                  {event.event_type === "created" && <>Order created in <span>{event.to_state_key}</span></>}
                  {(event.event_type === "assigned" || event.event_type === "sla_breach") && (event.note ?? event.event_type)}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {event.actor_name} · {new Date(event.created_at).toLocaleTimeString()}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}

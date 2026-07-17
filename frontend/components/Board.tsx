"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Order, Workflow } from "@/lib/types";
import { useLiveOrders, useNow } from "@/lib/useLiveOrders";
import { NewOrderModal } from "./NewOrderModal";
import { OrderCard } from "./OrderCard";
import { OrderDrawer } from "./OrderDrawer";
import { SimulatorToggle } from "./SimulatorToggle";

const statusStyles = {
  live: "bg-emerald-400",
  connecting: "bg-amber-400 animate-pulse",
  offline: "bg-red-400",
};

export function Board() {
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showNewOrder, setShowNewOrder] = useState(false);
  const { orders, setOrders, status, lastBreach } = useLiveOrders();
  const now = useNow();

  useEffect(() => {
    api
      .workflows()
      .then((wfs) => setWorkflow(wfs.find((w) => w.is_active) ?? wfs[0] ?? null))
      .catch(() => {});
  }, []);

  const columns = useMemo(() => {
    if (!workflow) return [];
    return workflow.states
      .filter((s) => !s.is_terminal)
      .sort((a, b) => a.position - b.position)
      .map((state) => ({
        state,
        orders: orders
          .filter((o) => o.current_state_id === state.id)
          .sort((a, b) => new Date(a.state_entered_at).getTime() - new Date(b.state_entered_at).getTime()),
      }));
  }, [workflow, orders]);

  const breachedCount = orders.filter((o) => o.sla_breached).length;
  const selected = orders.find((o) => o.id === selectedId) ?? null;

  const applyChange = (order: Order) => {
    setOrders((prev) => {
      const without = prev.filter((o) => o.id !== order.id);
      return order.is_closed ? without : [order, ...without];
    });
    if (order.is_closed) setSelectedId(null);
  };

  if (!workflow) {
    return <div className="flex flex-1 items-center justify-center text-muted">Loading workflow…</div>;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="sticky top-0 z-40 flex shrink-0 flex-wrap items-center gap-4 border-b border-edge bg-background/95 px-6 py-3 backdrop-blur">
        <h1 className="text-sm font-semibold">{workflow.name}</h1>
        <span className="flex items-center gap-1.5 text-xs text-muted">
          <span className={`h-2 w-2 rounded-full ${statusStyles[status]}`} />
          {status === "live" ? "live sync" : status}
        </span>
        <span className="text-xs text-muted">{orders.length} open</span>
        {breachedCount > 0 && (
          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-xs text-red-300">
            {breachedCount} SLA breached
          </span>
        )}
        {lastBreach && (
          <span className="truncate text-xs text-red-300/80">
            latest breach: {lastBreach.ref_code} in {lastBreach.current_state.label}
          </span>
        )}
        <div className="ml-auto flex items-center gap-3">
          <SimulatorToggle />
          <button
            onClick={() => setShowNewOrder(true)}
            className="rounded-md bg-accent/15 px-3 py-1.5 text-sm font-medium text-accent transition-colors hover:bg-accent/25"
          >
            + New order
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto p-4">
        {columns.map(({ state, orders: columnOrders }) => (
          <section
            key={state.id}
            className="flex h-full w-72 shrink-0 flex-col overflow-hidden rounded-xl border border-edge bg-surface/50"
          >
            <header className="sticky top-0 z-10 flex shrink-0 items-center gap-2 border-b border-edge bg-surface px-3 py-2.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: state.color }} />
              <span className="text-sm font-medium">{state.label}</span>
              <span className="ml-auto rounded-full bg-surface-2 px-2 py-px text-xs text-muted">
                {columnOrders.length}
              </span>
              {state.sla_minutes && (
                <span className="font-mono text-[10px] text-muted" title="SLA budget for this state">
                  {state.sla_minutes}m SLA
                </span>
              )}
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
              {columnOrders.map((order) => (
                <OrderCard key={order.id} order={order} now={now} onClick={() => setSelectedId(order.id)} />
              ))}
              {columnOrders.length === 0 && (
                <div className="rounded-lg border border-dashed border-edge/70 p-4 text-center text-xs text-muted">
                  empty
                </div>
              )}
            </div>
          </section>
        ))}
      </div>

      {selected && (
        <OrderDrawer
          order={selected}
          workflow={workflow}
          now={now}
          onClose={() => setSelectedId(null)}
          onChanged={applyChange}
        />
      )}
      {showNewOrder && (
        <NewOrderModal
          workflowId={workflow.id}
          onClose={() => setShowNewOrder(false)}
          onCreated={(order) => {
            applyChange(order);
            setShowNewOrder(false);
          }}
        />
      )}
    </div>
  );
}

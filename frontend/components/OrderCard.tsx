"use client";

import type { Order } from "@/lib/types";
import { SlaChip } from "./SlaChip";

const priorityStyles: Record<Order["priority"], string> = {
  normal: "hidden",
  high: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  urgent: "bg-red-500/15 text-red-300 border-red-500/40",
};

export function OrderCard({
  order,
  now,
  onClick,
}: {
  order: Order;
  now: number;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full rounded-lg border bg-surface p-3 text-left transition-all hover:border-accent/50 hover:bg-surface-2 ${
        order.sla_breached ? "border-red-500/50" : "border-edge"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-muted">{order.ref_code}</span>
        <span
          className={`rounded-full border px-1.5 py-px text-[10px] uppercase tracking-wide ${priorityStyles[order.priority]}`}
        >
          {order.priority}
        </span>
      </div>
      <div className="mt-1 truncate text-sm font-medium">{order.customer_name}</div>
      <div className="mt-0.5 truncate text-xs text-muted">{order.items_summary || "—"}</div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <SlaChip order={order} now={now} />
        <span className="text-xs text-muted">
          {order.assignee ? order.assignee.name.split(" ")[0] : "unassigned"} · $
          {order.total_amount.toFixed(0)}
        </span>
      </div>
    </button>
  );
}

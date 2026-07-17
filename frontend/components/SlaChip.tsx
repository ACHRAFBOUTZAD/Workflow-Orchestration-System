"use client";

import type { Order } from "@/lib/types";

function format(ms: number): string {
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

export function SlaChip({ order, now }: { order: Order; now: number }) {
  if (!order.sla_deadline) return null;

  const deadline = new Date(order.sla_deadline).getTime();
  const remaining = deadline - now;
  const slaTotal = (order.current_state.sla_minutes ?? 0) * 60_000;

  let cls = "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";
  let label = format(remaining);
  if (remaining <= 0 || order.sla_breached) {
    cls = "bg-red-500/15 text-red-300 border-red-500/40 animate-pulse";
    label = `breached ${format(remaining)} ago`;
  } else if (slaTotal > 0 && remaining < slaTotal * 0.25) {
    cls = "bg-amber-500/10 text-amber-300 border-amber-500/40";
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] ${cls}`}
      title="Time left in this state before SLA breach"
    >
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2.5M9 2h6" />
      </svg>
      {label}
    </span>
  );
}

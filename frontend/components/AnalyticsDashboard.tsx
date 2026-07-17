"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import type { AnalyticsData } from "@/lib/types";

const tooltipStyle = {
  backgroundColor: "#0b1f28",
  border: "1px solid #1b3947",
  borderRadius: 8,
  fontSize: 12,
};

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-edge bg-surface p-4">
      <div className="text-xs uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    const load = () => api.analytics().then(setData).catch(() => {});
    load();
    const id = setInterval(load, 10_000);
    return () => clearInterval(id);
  }, []);

  if (!data) {
    return <div className="flex flex-1 items-center justify-center text-muted">Loading analytics…</div>;
  }

  const { summary } = data;
  const throughput = data.throughput.map((t) => ({
    ...t,
    label: new Date(t.hour).toLocaleTimeString([], { hour: "2-digit" }),
  }));
  const bottleneck = [...data.state_durations].sort((a, b) => b.avg_minutes - a.avg_minutes)[0];

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 p-6">
      <div>
        <h1 className="text-lg font-semibold">Operational analytics</h1>
        <p className="mt-1 text-sm text-muted">Auto-refreshes every 10 seconds.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Open orders" value={String(summary.open_orders)} />
        <StatCard label="Completed" value={String(summary.closed_orders)} hint="all time" />
        <StatCard label="New in 24h" value={String(summary.orders_24h)} />
        <StatCard
          label="Avg cycle time"
          value={summary.avg_cycle_minutes != null ? `${summary.avg_cycle_minutes}m` : "—"}
          hint="creation to completion"
        />
        <StatCard
          label="SLA breach rate"
          value={`${summary.sla_breach_rate}%`}
          hint={`${summary.sla_breached_total} orders breached`}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-edge bg-surface p-4">
          <h2 className="text-sm font-semibold">Avg time in each state (minutes)</h2>
          <p className="mt-0.5 text-xs text-muted">
            {bottleneck
              ? `Current bottleneck: ${bottleneck.state_label} (${bottleneck.avg_minutes}m avg)`
              : "No completed transitions yet — start the simulator."}
          </p>
          <div className="mt-3 h-64">
            <ResponsiveContainer>
              <BarChart data={data.state_durations}>
                <CartesianGrid stroke="#1b3947" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="state_label" tick={{ fill: "#7d99a6", fontSize: 11 }} interval={0} angle={-15} dy={8} height={45} />
                <YAxis tick={{ fill: "#7d99a6", fontSize: 11 }} width={36} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#102a3555" }} />
                <Bar dataKey="avg_minutes" name="avg minutes" radius={[4, 4, 0, 0]}>
                  {data.state_durations.map((entry) => (
                    <Cell key={entry.state_key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-edge bg-surface p-4">
          <h2 className="text-sm font-semibold">Throughput, last 24h</h2>
          <p className="mt-0.5 text-xs text-muted">Orders created vs completed per hour.</p>
          <div className="mt-3 h-64">
            <ResponsiveContainer>
              <LineChart data={throughput}>
                <CartesianGrid stroke="#1b3947" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#7d99a6", fontSize: 11 }} minTickGap={24} />
                <YAxis tick={{ fill: "#7d99a6", fontSize: 11 }} width={36} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Line type="monotone" dataKey="created" stroke="#2dd4bf" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="closed" stroke="#8b5cf6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-edge bg-surface p-4">
        <h2 className="text-sm font-semibold">Agent performance</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b border-edge text-left text-xs uppercase tracking-wide text-muted">
              <th className="pb-2 font-medium">Agent</th>
              <th className="pb-2 font-medium">Open</th>
              <th className="pb-2 font-medium">Completed</th>
              <th className="pb-2 font-medium">SLA breaches</th>
            </tr>
          </thead>
          <tbody>
            {data.agent_performance.map((agent) => (
              <tr key={agent.name} className="border-b border-edge/50 last:border-0">
                <td className="py-2">{agent.name}</td>
                <td className="py-2 font-mono">{agent.open}</td>
                <td className="py-2 font-mono">{agent.closed}</td>
                <td className={`py-2 font-mono ${agent.breaches > 0 ? "text-red-300" : ""}`}>{agent.breaches}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

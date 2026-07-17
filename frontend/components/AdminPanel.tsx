"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AgentWorkload, SimulatorConfig, Workflow } from "@/lib/types";
import { WorkflowEditor } from "./WorkflowEditor";

export function AdminPanel() {
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [agents, setAgents] = useState<AgentWorkload[]>([]);
  const [sim, setSim] = useState<SimulatorConfig | null>(null);

  const load = () => {
    api.workflows().then((wfs) => setWorkflow(wfs.find((w) => w.is_active) ?? wfs[0] ?? null)).catch(() => {});
    api.agents().then(setAgents).catch(() => {});
    api.simulator().then(setSim).catch(() => {});
  };

  useEffect(() => {
    load();
    const id = setInterval(() => api.agents().then(setAgents).catch(() => {}), 5000);
    return () => clearInterval(id);
  }, []);

  const updateSim = async (patch: Partial<SimulatorConfig>) => {
    if (!sim) return;
    const next = { ...sim, ...patch };
    setSim(next);
    setSim(await api.setSimulator(next));
  };

  return (
    <div className="mx-auto grid w-full max-w-[1600px] gap-6 p-6 lg:grid-cols-[1fr_320px]">
      <div>
        <h1 className="text-lg font-semibold">Workflow configuration</h1>
        <p className="mt-1 text-sm text-muted">
          Define the states an order moves through, the allowed transitions, SLA budgets per state, and how
          new orders are assigned. Saving publishes a new version (requires no open orders).
        </p>
        {workflow ? (
          <WorkflowEditor key={workflow.id} workflow={workflow} onSaved={load} />
        ) : (
          <p className="mt-6 text-muted">Loading…</p>
        )}
      </div>

      <div className="space-y-6">
        <section className="rounded-xl border border-edge bg-surface p-4">
          <h2 className="text-sm font-semibold">Order simulator</h2>
          <p className="mt-1 text-xs text-muted">
            Generates fake incoming orders and simulated agent activity so you can watch the system run.
          </p>
          {sim && (
            <div className="mt-3 space-y-3 text-sm">
              <label className="flex items-center justify-between">
                <span>Enabled</span>
                <input type="checkbox" checked={sim.enabled} onChange={(e) => updateSim({ enabled: e.target.checked })} />
              </label>
              <label className="block">
                <div className="flex justify-between text-xs text-muted">
                  <span>Incoming orders / minute</span>
                  <span className="font-mono">{sim.orders_per_minute}</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="30"
                  step="1"
                  value={sim.orders_per_minute}
                  onChange={(e) => updateSim({ orders_per_minute: Number(e.target.value) })}
                  className="mt-1 w-full accent-teal-400"
                />
              </label>
              <label className="flex items-center justify-between">
                <span>Simulated agents progress orders</span>
                <input
                  type="checkbox"
                  checked={sim.auto_advance}
                  onChange={(e) => updateSim({ auto_advance: e.target.checked })}
                />
              </label>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-edge bg-surface p-4">
          <h2 className="text-sm font-semibold">Team workload</h2>
          <p className="mt-1 text-xs text-muted">Open orders vs capacity, updated every 5s.</p>
          <ul className="mt-3 space-y-3">
            {agents.map((agent) => {
              const pct = Math.min(100, (agent.open_orders / agent.capacity) * 100);
              return (
                <li key={agent.id} className="text-sm">
                  <div className="flex justify-between">
                    <span>
                      {agent.name}
                      {agent.role !== "agent" && <span className="ml-1 text-xs text-muted">({agent.role})</span>}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {agent.open_orders}/{agent.capacity}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className={`h-full rounded-full ${pct >= 100 ? "bg-red-400" : pct > 70 ? "bg-amber-400" : "bg-accent"}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

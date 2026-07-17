"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Workflow } from "@/lib/types";

interface EditState {
  client_id: string;
  label: string;
  color: string;
  sla_minutes: number | null;
  is_initial: boolean;
  is_terminal: boolean;
}

interface EditTransition {
  from_client_id: string;
  to_client_id: string;
}

const PALETTE = ["#3b82f6", "#8b5cf6", "#f59e0b", "#06b6d4", "#10b981", "#22c55e", "#ef4444", "#ec4899"];

function keyFor(label: string): string {
  return label.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "state";
}

export function WorkflowEditor({ workflow, onSaved }: { workflow: Workflow; onSaved: () => void }) {
  const [name, setName] = useState(workflow.name);
  const [strategy, setStrategy] = useState(workflow.assignment_strategy);
  const [states, setStates] = useState<EditState[]>(
    workflow.states.map((s) => ({
      client_id: String(s.id),
      label: s.label,
      color: s.color,
      sla_minutes: s.sla_minutes,
      is_initial: s.is_initial,
      is_terminal: s.is_terminal,
    }))
  );
  const [transitions, setTransitions] = useState<EditTransition[]>(
    workflow.transitions.map((t) => ({
      from_client_id: String(t.from_state_id),
      to_client_id: String(t.to_state_id),
    }))
  );
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const labelFor = useMemo(() => {
    const map = new Map(states.map((s) => [s.client_id, s.label]));
    return (clientId: string) => map.get(clientId) ?? "?";
  }, [states]);

  const patchState = (clientId: string, patch: Partial<EditState>) => {
    setStates((prev) =>
      prev.map((s) => {
        if (s.client_id !== clientId) return patch.is_initial ? { ...s, is_initial: false } : s;
        return { ...s, ...patch };
      })
    );
  };

  const addState = () => {
    const id = `new-${crypto.randomUUID()}`;
    setStates((prev) => [
      ...prev,
      {
        client_id: id,
        label: `State ${prev.length + 1}`,
        color: PALETTE[prev.length % PALETTE.length],
        sla_minutes: 30,
        is_initial: prev.length === 0,
        is_terminal: false,
      },
    ]);
  };

  const removeState = (clientId: string) => {
    setStates((prev) => prev.filter((s) => s.client_id !== clientId));
    setTransitions((prev) => prev.filter((t) => t.from_client_id !== clientId && t.to_client_id !== clientId));
  };

  const move = (index: number, delta: number) => {
    setStates((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addTransition = () => {
    if (states.length < 2) return;
    setTransitions((prev) => [...prev, { from_client_id: states[0].client_id, to_client_id: states[1].client_id }]);
  };

  const save = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await api.saveWorkflow(workflow.id, {
        name,
        order_type: workflow.order_type,
        assignment_strategy: strategy,
        states: states.map((s, i) => ({
          client_id: s.client_id,
          key: keyFor(s.label),
          label: s.label,
          position: i,
          color: s.color,
          sla_minutes: s.is_terminal ? null : s.sla_minutes,
          is_initial: s.is_initial,
          is_terminal: s.is_terminal,
        })),
        transitions,
      });
      setMessage({ kind: "ok", text: "Workflow published. New orders will follow the updated flow." });
      onSaved();
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Failed to save" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-5 space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="block text-sm">
          <span className="text-muted">Workflow name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-64 rounded-md border border-edge bg-surface-2 px-3 py-2"
          />
        </label>
        <label className="block text-sm">
          <span className="text-muted">Assignment rule</span>
          <select
            value={strategy}
            onChange={(e) => setStrategy(e.target.value)}
            className="mt-1 block rounded-md border border-edge bg-surface-2 px-3 py-2"
          >
            <option value="least_loaded">Least loaded agent</option>
            <option value="round_robin">Round robin</option>
          </select>
        </label>
        <button
          onClick={save}
          disabled={busy}
          className="ml-auto rounded-md bg-accent/15 px-4 py-2 text-sm font-medium text-accent hover:bg-accent/25 disabled:opacity-50"
        >
          {busy ? "Publishing…" : "Publish workflow"}
        </button>
      </div>

      {message && (
        <p
          className={`rounded-md border p-2.5 text-sm ${
            message.kind === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/40 bg-red-500/10 text-red-300"
          }`}
        >
          {message.text}
        </p>
      )}

      <section className="rounded-xl border border-edge bg-surface">
        <header className="flex items-center justify-between border-b border-edge px-4 py-3">
          <h2 className="text-sm font-semibold">States</h2>
          <button onClick={addState} className="text-sm text-accent hover:underline">
            + Add state
          </button>
        </header>
        <div className="divide-y divide-edge/60">
          {states.map((state, index) => (
            <div key={state.client_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
              <div className="flex flex-col">
                <button onClick={() => move(index, -1)} className="text-xs text-muted hover:text-foreground">▲</button>
                <button onClick={() => move(index, 1)} className="text-xs text-muted hover:text-foreground">▼</button>
              </div>
              <input
                type="color"
                value={state.color}
                onChange={(e) => patchState(state.client_id, { color: e.target.value })}
                className="h-7 w-7 cursor-pointer rounded border border-edge bg-transparent"
                title="Column color"
              />
              <input
                value={state.label}
                onChange={(e) => patchState(state.client_id, { label: e.target.value })}
                className="w-44 rounded-md border border-edge bg-surface-2 px-2 py-1.5"
              />
              <label className="flex items-center gap-1.5 text-xs text-muted">
                SLA
                <input
                  type="number"
                  min="1"
                  disabled={state.is_terminal}
                  value={state.sla_minutes ?? ""}
                  onChange={(e) =>
                    patchState(state.client_id, {
                      sla_minutes: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                  className="w-16 rounded-md border border-edge bg-surface-2 px-2 py-1.5 disabled:opacity-40"
                />
                min
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="radio"
                  name="initial-state"
                  checked={state.is_initial}
                  onChange={() => patchState(state.client_id, { is_initial: true, is_terminal: false })}
                />
                initial
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={state.is_terminal}
                  onChange={(e) =>
                    patchState(state.client_id, {
                      is_terminal: e.target.checked,
                      is_initial: e.target.checked ? false : state.is_initial,
                    })
                  }
                />
                terminal
              </label>
              <button
                onClick={() => removeState(state.client_id)}
                className="ml-auto text-xs text-red-400/80 hover:text-red-300"
              >
                remove
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-edge bg-surface">
        <header className="flex items-center justify-between border-b border-edge px-4 py-3">
          <h2 className="text-sm font-semibold">Allowed transitions</h2>
          <button onClick={addTransition} className="text-sm text-accent hover:underline">
            + Add transition
          </button>
        </header>
        <div className="grid gap-2 p-4 sm:grid-cols-2">
          {transitions.map((t, index) => (
            <div key={index} className="flex items-center gap-2 rounded-md border border-edge bg-surface-2/50 px-2 py-1.5 text-sm">
              <select
                value={t.from_client_id}
                onChange={(e) =>
                  setTransitions((prev) =>
                    prev.map((x, i) => (i === index ? { ...x, from_client_id: e.target.value } : x))
                  )
                }
                className="flex-1 rounded border border-edge bg-surface px-2 py-1"
              >
                {states.map((s) => (
                  <option key={s.client_id} value={s.client_id}>{s.label}</option>
                ))}
              </select>
              <span className="text-muted">→</span>
              <select
                value={t.to_client_id}
                onChange={(e) =>
                  setTransitions((prev) =>
                    prev.map((x, i) => (i === index ? { ...x, to_client_id: e.target.value } : x))
                  )
                }
                className="flex-1 rounded border border-edge bg-surface px-2 py-1"
              >
                {states.map((s) => (
                  <option key={s.client_id} value={s.client_id}>{s.label}</option>
                ))}
              </select>
              <button
                onClick={() => setTransitions((prev) => prev.filter((_, i) => i !== index))}
                className="px-1 text-red-400/80 hover:text-red-300"
                title={`Remove ${labelFor(t.from_client_id)} → ${labelFor(t.to_client_id)}`}
              >
                ✕
              </button>
            </div>
          ))}
          {transitions.length === 0 && <p className="text-sm text-muted">No transitions defined.</p>}
        </div>
      </section>
    </div>
  );
}

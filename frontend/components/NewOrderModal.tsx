"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { Order } from "@/lib/types";

export function NewOrderModal({
  workflowId,
  onClose,
  onCreated,
}: {
  workflowId: number;
  onClose: () => void;
  onCreated: (order: Order) => void;
}) {
  const [customer, setCustomer] = useState("");
  const [items, setItems] = useState("");
  const [amount, setAmount] = useState("50");
  const [priority, setPriority] = useState("normal");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await api.createOrder({
          workflow_id: workflowId,
          customer_name: customer,
          items_summary: items,
          total_amount: parseFloat(amount) || 0,
          priority,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create order");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm space-y-3 rounded-xl border border-edge bg-surface p-5"
      >
        <h2 className="font-semibold">New order</h2>
        <label className="block text-sm">
          <span className="text-muted">Customer</span>
          <input
            required
            value={customer}
            onChange={(e) => setCustomer(e.target.value)}
            className="mt-1 w-full rounded-md border border-edge bg-surface-2 px-3 py-2"
            placeholder="Jane Doe"
          />
        </label>
        <label className="block text-sm">
          <span className="text-muted">Items</span>
          <input
            value={items}
            onChange={(e) => setItems(e.target.value)}
            className="mt-1 w-full rounded-md border border-edge bg-surface-2 px-3 py-2"
            placeholder="Laptop stand, USB-C hub"
          />
        </label>
        <div className="flex gap-3">
          <label className="block flex-1 text-sm">
            <span className="text-muted">Total ($)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-surface-2 px-3 py-2"
            />
          </label>
          <label className="block flex-1 text-sm">
            <span className="text-muted">Priority</span>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="mt-1 w-full rounded-md border border-edge bg-surface-2 px-3 py-2"
            >
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        {error && <p className="text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-surface-2">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-accent/15 px-3 py-1.5 text-sm font-medium text-accent hover:bg-accent/25 disabled:opacity-50"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
}

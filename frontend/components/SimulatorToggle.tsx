"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { SimulatorConfig } from "@/lib/types";

export function SimulatorToggle() {
  const [config, setConfig] = useState<SimulatorConfig | null>(null);

  useEffect(() => {
    api.simulator().then(setConfig).catch(() => {});
  }, []);

  if (!config) return null;

  const toggle = async () => {
    const next = { ...config, enabled: !config.enabled };
    setConfig(next);
    setConfig(await api.setSimulator(next));
  };

  return (
    <button
      onClick={toggle}
      className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors ${
        config.enabled
          ? "border-accent/50 bg-accent/10 text-accent"
          : "border-edge text-muted hover:text-foreground"
      }`}
      title="Generates fake incoming orders and simulated agent activity"
    >
      <span className={`h-2 w-2 rounded-full ${config.enabled ? "bg-accent animate-pulse" : "bg-muted"}`} />
      Simulator {config.enabled ? "on" : "off"}
    </button>
  );
}

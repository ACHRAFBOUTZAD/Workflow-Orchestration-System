"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, WS_URL } from "./api";
import type { Order, WsMessage } from "./types";

export type ConnectionStatus = "connecting" | "live" | "offline";

/** Fetches open orders and keeps them in sync via the WebSocket feed. */
export function useLiveOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [lastBreach, setLastBreach] = useState<Order | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refetch = useCallback(() => {
    api.orders().then(setOrders).catch(() => {});
  }, []);

  useEffect(() => {
    refetch();
    let ws: WebSocket | null = null;
    let closed = false;

    const connect = () => {
      setStatus("connecting");
      ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        setStatus("live");
        refetch(); // catch up on anything missed while disconnected
      };

      ws.onmessage = (event) => {
        const msg: WsMessage = JSON.parse(event.data);
        const order = msg.payload;
        setOrders((prev) => {
          const without = prev.filter((o) => o.id !== order.id);
          return order.is_closed ? without : [order, ...without];
        });
        if (msg.type === "order.sla_breach") setLastBreach(order);
      };

      ws.onclose = () => {
        if (closed) return;
        setStatus("offline");
        retryRef.current = setTimeout(connect, 2000);
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryRef.current) clearTimeout(retryRef.current);
      ws?.close();
    };
  }, [refetch]);

  return { orders, setOrders, status, lastBreach, refetch };
}

/** Ticking clock for live SLA countdowns. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

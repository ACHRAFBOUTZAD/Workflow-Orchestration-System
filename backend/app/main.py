import asyncio
import logging
import random
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .config import SLA_SCAN_INTERVAL
from .database import Base, SessionLocal, engine
from .engine.simulator import advance_random_order, create_fake_order, sim_state
from .engine.sla import scan_breaches
from .engine.state_machine import serialize_order
from .routers import agents, analytics, orders, simulator, workflows
from .seed import seed
from .ws import manager

logger = logging.getLogger("uvicorn.error")

SIM_TICK_SECONDS = 2.0


def _sla_scan_sync() -> list[dict]:
    with SessionLocal() as db:
        return [serialize_order(o) for o in scan_breaches(db)]


def _sim_tick_sync() -> list[tuple[str, dict]]:
    """Run one simulator tick in a worker thread; returns WS events to broadcast."""
    events: list[tuple[str, dict]] = []
    with SessionLocal() as db:
        create_probability = sim_state.orders_per_minute * SIM_TICK_SECONDS / 60.0
        if random.random() < create_probability:
            order = create_fake_order(db)
            if order is not None:
                events.append(("order.created", serialize_order(order)))
        if sim_state.auto_advance and random.random() < 0.55:
            order = advance_random_order(db)
            if order is not None:
                events.append(("order.updated", serialize_order(order)))
    return events


async def sla_loop() -> None:
    while True:
        try:
            breached = await asyncio.to_thread(_sla_scan_sync)
            for payload in breached:
                await manager.broadcast("order.sla_breach", payload)
        except Exception:
            logger.exception("SLA watcher tick failed")
        await asyncio.sleep(SLA_SCAN_INTERVAL)


async def simulator_loop() -> None:
    while True:
        try:
            if sim_state.enabled:
                events = await asyncio.to_thread(_sim_tick_sync)
                for event_type, payload in events:
                    await manager.broadcast(event_type, payload)
        except Exception:
            logger.exception("Simulator tick failed")
        await asyncio.sleep(SIM_TICK_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    tasks = [asyncio.create_task(sla_loop()), asyncio.create_task(simulator_loop())]
    yield
    for task in tasks:
        task.cancel()


app = FastAPI(title="Workflow Orchestration System", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:3001"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(workflows.router)
app.include_router(orders.router)
app.include_router(agents.router)
app.include_router(analytics.router)
app.include_router(simulator.router)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            # Clients don't send anything meaningful; keep the socket alive.
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)


@app.get("/api/health")
def health():
    return {"status": "ok"}

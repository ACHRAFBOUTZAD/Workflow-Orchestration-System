<div align="center">

# Workflow Orchestration System

**Configurable workflows with order-state transitions, assignment rules, SLA timers,<br>live status sync, and analytics for operational decision-making.**

[![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![WebSockets](https://img.shields.io/badge/WebSockets-live_sync-2dd4bf)](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API)

</div>

---

An internal operations platform where a fulfillment team processes orders through a workflow that the team itself configures — think *"Jira for orders."* Administrators define the states an order moves through, the allowed transitions between them, the SLA budget for each state, and how work is distributed across agents. Agents work orders on a real-time Kanban board, while supervisors monitor throughput, SLA compliance, and bottlenecks on an analytics dashboard.

## Table of Contents

- [Key Features](#key-features)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [API Reference](#api-reference)
- [Data Model](#data-model)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Testing](#testing)
- [Roadmap](#roadmap)

## Key Features

| Feature | Description |
|---|---|
| **Configurable workflows** | States, transitions, colors, and SLA budgets are data — not code. Publish a new workflow version from the admin UI without redeploying. |
| **Enforced state machine** | The backend validates every transition against the workflow definition and rejects illegal moves with a clear error listing the allowed next states. |
| **Assignment rules** | New orders are auto-assigned using a *least-loaded* or *round-robin* strategy, respecting each agent's configured capacity. |
| **SLA timers & escalation** | Every state carries a time budget. A background watcher detects breaches within seconds, escalates the order to urgent priority, and alerts all connected clients. |
| **Live status sync** | The Kanban board is synchronized across all connected browsers over WebSockets. SLA countdowns tick in real time on every card. |
| **Operational analytics** | Average time per state (bottleneck detection), hourly throughput, SLA breach rate, cycle time, and per-agent performance. |
| **Full audit trail** | Every creation, transition, assignment, and SLA breach is recorded as an immutable event with actor and time-in-state. |
| **Order simulator** | Built-in traffic generator creates realistic incoming orders and simulated agent activity, so the entire system can be demonstrated without real traffic. |

## Architecture

```mermaid
flowchart LR
    subgraph Frontend["Next.js Frontend :3000"]
        board["Live Board<br/>(Kanban + SLA countdowns)"]
        admin["Workflow & Rules<br/>(admin editor)"]
        charts["Analytics<br/>(dashboard)"]
    end

    subgraph Backend["FastAPI Backend :8001"]
        rest["REST API"]
        ws["WebSocket Hub /ws"]
        engine["State-Machine Engine<br/>+ Assignment Rules"]
        sla["SLA Watcher<br/>(background loop)"]
        sim["Order Simulator<br/>(background loop)"]
    end

    db[("PostgreSQL :5433")]

    board <--"REST"--> rest
    admin <--"REST"--> rest
    charts <--"REST"--> rest
    ws --"live events"--> board
    rest --> engine
    engine --> db
    sla --> db
    sim --> engine
    sla --"breach alerts"--> ws
    sim --"order events"--> ws
```

**Request flow.** All mutations go through the state-machine engine, which validates the transition against the active workflow definition, applies assignment rules, computes the next SLA deadline, and appends to the audit log — then broadcasts the updated order to every connected client. Two background loops run inside the API process: the SLA watcher (scans for deadline breaches every 5 s) and the simulator (generates orders and simulated agent activity when enabled).

## Getting Started

### Prerequisites

| Requirement | Version |
|---|---|
| Docker | 20+ |
| Python | 3.12+ |
| Node.js | 20+ |

### 1 — Database

```bash
docker compose up -d
```

PostgreSQL 16 starts on `localhost:5433` (user / password / database: `workflow` / `workflow` / `workflow_db`).

### 2 — Backend

```bash
cd backend
python -m venv .venv

# Windows
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m uvicorn app.main:app --port 8001

# macOS / Linux
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --port 8001
```

On first start the backend creates all tables and seeds a default **E-commerce Order Fulfillment** workflow plus a five-person team. Interactive API documentation is available at [http://localhost:8001/docs](http://localhost:8001/docs).

### 3 — Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), switch **Simulator on** in the board header, and watch orders flow through the pipeline in real time.

## Usage

| Page | Route | Purpose |
|---|---|---|
| **Live Board** | `/` | Real-time Kanban view of all open orders, grouped by state. Click a card to transition it, reassign it, or inspect its full history. SLA chips turn amber near the deadline and red on breach. |
| **Workflow & Rules** | `/admin` | Edit states (label, color, SLA budget, initial/terminal flags), allowed transitions, and the assignment strategy. Publishing creates a new workflow version. Includes simulator controls and a live team-workload panel. |
| **Analytics** | `/analytics` | KPI cards, average time per state with bottleneck callout, 24-hour throughput chart, and an agent performance table. Auto-refreshes every 10 seconds. |

**Default seeded workflow:**

```
New → Payment Verified → Preparing → Quality Check → Out for Delivery → Delivered
                                          │    ▲
                                          └────┘  (rework loop on failed QC)

New / Payment Verified / Preparing → Cancelled
```

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/workflows` | List workflow definitions (states + transitions) |
| `POST` | `/api/workflows` | Create a workflow |
| `PUT` | `/api/workflows/{id}` | Publish a new version of a workflow |
| `GET` | `/api/orders` | List open orders (`include_closed=true` for history) |
| `POST` | `/api/orders` | Create an order (auto-assigned, initial state, SLA started) |
| `POST` | `/api/orders/{id}/transition` | Move an order to a new state (validated) |
| `POST` | `/api/orders/{id}/assign` | Assign or unassign an order |
| `GET` | `/api/orders/{id}/events` | Full audit trail for an order |
| `GET` | `/api/agents` | Team members with current open-order counts |
| `GET` | `/api/analytics` | Summary KPIs, state durations, throughput, agent performance |
| `GET` / `POST` | `/api/simulator` | Read or update simulator configuration |
| `WS` | `/ws` | Live event stream: `order.created`, `order.updated`, `order.sla_breach` |

## Data Model

```mermaid
erDiagram
    WORKFLOW ||--|{ WORKFLOW_STATE : "has"
    WORKFLOW ||--o{ WORKFLOW_TRANSITION : "allows"
    WORKFLOW_STATE ||--o{ WORKFLOW_TRANSITION : "from / to"
    WORKFLOW ||--o{ ORDER : "governs"
    WORKFLOW_STATE ||--o{ ORDER : "current state"
    USER ||--o{ ORDER : "assigned"
    ORDER ||--o{ ORDER_EVENT : "audit trail"

    WORKFLOW {
        string name
        string assignment_strategy
        bool is_active
    }
    WORKFLOW_STATE {
        string key
        string label
        int sla_minutes
        bool is_initial
        bool is_terminal
    }
    ORDER {
        string ref_code
        string priority
        datetime sla_deadline
        bool sla_breached
        bool is_closed
    }
    ORDER_EVENT {
        string event_type
        string actor_name
        float duration_seconds
    }
    USER {
        string name
        string role
        int capacity
    }
```

Workflow edits are **versioned**: publishing deactivates the previous definition and creates a new active one, so closed orders keep their historical state references intact.

## Project Structure

```
workflow-orchestration/
├── docker-compose.yml          # PostgreSQL 16
├── backend/
│   ├── requirements.txt
│   ├── smoke_test.py           # End-to-end API smoke test
│   └── app/
│       ├── main.py             # App entrypoint, WebSocket hub, background loops
│       ├── config.py           # Environment configuration
│       ├── database.py         # SQLAlchemy engine / session
│       ├── models.py           # ORM models
│       ├── schemas.py          # Pydantic request/response schemas
│       ├── seed.py             # Default workflow + team seed
│       ├── ws.py               # WebSocket connection manager
│       ├── engine/
│       │   ├── state_machine.py    # Transition validation + audit logging
│       │   ├── assignment.py       # Least-loaded / round-robin strategies
│       │   ├── sla.py              # SLA breach scanner
│       │   └── simulator.py        # Traffic generator
│       └── routers/            # orders, workflows, agents, analytics, simulator
└── frontend/
    ├── app/                    # Routes: / (board), /admin, /analytics
    ├── components/             # Board, OrderDrawer, WorkflowEditor, AnalyticsDashboard, ...
    └── lib/                    # API client, types, live-orders WebSocket hook
```

## Configuration

| Variable | Location | Default | Purpose |
|---|---|---|---|
| `DATABASE_URL` | backend env | `postgresql+psycopg2://workflow:workflow@localhost:5433/workflow_db` | PostgreSQL connection string |
| `SLA_SCAN_INTERVAL` | backend env | `5` | Seconds between SLA breach scans |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | `http://localhost:8001` | Backend base URL (also derives the WebSocket URL) |

## Testing

With the backend running, execute the smoke test:

```bash
cd backend
.venv\Scripts\python smoke_test.py    # Windows
```

It exercises the full API surface: workflow retrieval, order creation with auto-assignment, a valid transition, rejection of an illegal transition, the audit trail, agent workloads, analytics, and simulator configuration.

## Roadmap

- [ ] Authentication with roles (agent / supervisor / admin) and per-user board filtering
- [ ] Transition guards (e.g. require payment confirmation before *Preparing*)
- [ ] Multiple concurrent workflows routed by order type
- [ ] Escalation actions beyond priority bump (auto-reassign, supervisor notifications)
- [ ] Historical analytics with date-range selection and CSV export

## License

Released under the MIT License.

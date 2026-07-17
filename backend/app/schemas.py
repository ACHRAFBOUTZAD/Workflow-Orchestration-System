from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Users ----------

class UserOut(ORMModel):
    id: int
    name: str
    role: str
    capacity: int
    is_active: bool


class AgentWorkload(UserOut):
    open_orders: int


# ---------- Workflow definition ----------

class StateOut(ORMModel):
    id: int
    key: str
    label: str
    position: int
    color: str
    sla_minutes: int | None
    is_initial: bool
    is_terminal: bool


class TransitionOut(ORMModel):
    id: int
    from_state_id: int
    to_state_id: int


class WorkflowOut(ORMModel):
    id: int
    name: str
    order_type: str
    assignment_strategy: str
    is_active: bool
    states: list[StateOut]
    transitions: list[TransitionOut]


class StateIn(BaseModel):
    # client_id lets the editor reference states in transitions before DB ids exist
    client_id: str
    key: str
    label: str
    position: int = 0
    color: str = "#64748b"
    sla_minutes: int | None = None
    is_initial: bool = False
    is_terminal: bool = False


class TransitionIn(BaseModel):
    from_client_id: str
    to_client_id: str


class WorkflowIn(BaseModel):
    name: str
    order_type: str = "standard"
    assignment_strategy: str = "least_loaded"
    states: list[StateIn]
    transitions: list[TransitionIn]


# ---------- Orders ----------

class OrderOut(ORMModel):
    id: int
    ref_code: str
    workflow_id: int
    current_state_id: int
    assigned_to_id: int | None
    customer_name: str
    total_amount: float
    priority: str
    items_summary: str
    created_at: datetime
    state_entered_at: datetime
    sla_deadline: datetime | None
    sla_breached: bool
    is_closed: bool

    current_state: StateOut
    assignee: UserOut | None


class OrderCreate(BaseModel):
    workflow_id: int
    customer_name: str
    total_amount: float = 0.0
    priority: str = "normal"
    items_summary: str = ""


class TransitionRequest(BaseModel):
    to_state_id: int
    actor_name: str = "operator"


class AssignRequest(BaseModel):
    user_id: int | None  # null = unassign


class EventOut(ORMModel):
    id: int
    event_type: str
    from_state_key: str | None
    to_state_key: str | None
    actor_name: str | None
    note: str | None
    duration_seconds: float | None
    created_at: datetime


# ---------- Simulator ----------

class SimulatorConfig(BaseModel):
    enabled: bool
    orders_per_minute: float = 6.0
    auto_advance: bool = True  # simulated agents randomly progress orders

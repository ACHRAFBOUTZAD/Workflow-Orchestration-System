"""Order simulator: generates fake incoming orders and simulated agent activity
so the board, SLA timers, and analytics have live data to show."""

import random

from faker import Faker
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Order, Workflow, WorkflowTransition
from .state_machine import create_order, transition_order

fake = Faker()

ITEM_POOL = [
    "Wireless earbuds", "Phone case", "Laptop stand", "Mechanical keyboard",
    "USB-C hub", "Desk lamp", "Coffee grinder", "Running shoes", "Backpack",
    "Water bottle", "Monitor 27\"", "Webcam", "Yoga mat", "Notebook set",
]


class SimulatorState:
    def __init__(self) -> None:
        self.enabled = False
        self.orders_per_minute = 6.0
        self.auto_advance = True

    def as_dict(self) -> dict:
        return {
            "enabled": self.enabled,
            "orders_per_minute": self.orders_per_minute,
            "auto_advance": self.auto_advance,
        }


sim_state = SimulatorState()

SIM_AGENT_NAMES = ["sim-bot-alpha", "sim-bot-bravo", "sim-bot-charlie"]


def create_fake_order(db: Session) -> Order | None:
    workflow = db.scalar(select(Workflow).where(Workflow.is_active.is_(True)))
    if workflow is None:
        return None
    n_items = random.randint(1, 4)
    items = random.sample(ITEM_POOL, n_items)
    priority = random.choices(["normal", "high"], weights=[0.8, 0.2])[0]
    return create_order(
        db,
        workflow,
        customer_name=fake.name(),
        total_amount=round(random.uniform(15, 450), 2),
        priority=priority,
        items_summary=", ".join(items),
        actor_name="simulator",
    )


def advance_random_order(db: Session) -> Order | None:
    """Simulate an agent progressing a random open order one step forward."""
    open_orders = db.scalars(
        select(Order).where(Order.is_closed.is_(False))
    ).all()
    if not open_orders:
        return None

    order = random.choice(open_orders)
    transitions = db.scalars(
        select(WorkflowTransition).where(
            WorkflowTransition.workflow_id == order.workflow_id,
            WorkflowTransition.from_state_id == order.current_state_id,
        )
    ).all()
    if not transitions:
        return None

    # Strongly prefer forward movement over cancellation-style jumps.
    forward = [t for t in transitions if t.to_state.position > order.current_state.position]
    weights = [10 if t in forward else 1 for t in transitions]
    chosen = random.choices(transitions, weights=weights)[0]
    return transition_order(db, order, chosen.to_state_id, actor_name=random.choice(SIM_AGENT_NAMES))

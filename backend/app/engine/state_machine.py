"""Core order state-machine: creation, transition validation, and audit logging."""

import random
import string
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Order, OrderEvent, Workflow, WorkflowState, WorkflowTransition, utcnow
from ..schemas import OrderOut
from .assignment import pick_agent


class TransitionError(Exception):
    pass


def serialize_order(order: Order) -> dict:
    return OrderOut.model_validate(order).model_dump(mode="json")


def _make_ref_code() -> str:
    suffix = "".join(random.choices(string.digits, k=6))
    return f"ORD-{suffix}"


def _sla_deadline_for(state: WorkflowState):
    if state.sla_minutes and not state.is_terminal:
        return utcnow() + timedelta(minutes=state.sla_minutes)
    return None


def create_order(
    db: Session,
    workflow: Workflow,
    customer_name: str,
    total_amount: float = 0.0,
    priority: str = "normal",
    items_summary: str = "",
    actor_name: str = "system",
) -> Order:
    initial = next((s for s in workflow.states if s.is_initial), None)
    if initial is None:
        raise TransitionError("Workflow has no initial state")

    order = Order(
        ref_code=_make_ref_code(),
        workflow_id=workflow.id,
        current_state_id=initial.id,
        customer_name=customer_name,
        total_amount=total_amount,
        priority=priority,
        items_summary=items_summary,
        state_entered_at=utcnow(),
        sla_deadline=_sla_deadline_for(initial),
    )

    agent = pick_agent(db, workflow)
    if agent is not None:
        order.assigned_to_id = agent.id

    db.add(order)
    db.flush()

    db.add(OrderEvent(
        order_id=order.id,
        event_type="created",
        to_state_key=initial.key,
        actor_name=actor_name,
    ))
    if agent is not None:
        db.add(OrderEvent(
            order_id=order.id,
            event_type="assigned",
            actor_name="system",
            note=f"Auto-assigned to {agent.name} ({workflow.assignment_strategy})",
        ))
    db.commit()
    db.refresh(order)
    return order


def allowed_next_states(db: Session, order: Order) -> list[WorkflowState]:
    transitions = db.scalars(
        select(WorkflowTransition).where(
            WorkflowTransition.workflow_id == order.workflow_id,
            WorkflowTransition.from_state_id == order.current_state_id,
        )
    ).all()
    return [t.to_state for t in transitions]


def transition_order(db: Session, order: Order, to_state_id: int, actor_name: str = "operator") -> Order:
    if order.is_closed:
        raise TransitionError("Order is already closed")

    transition = db.scalar(
        select(WorkflowTransition).where(
            WorkflowTransition.workflow_id == order.workflow_id,
            WorkflowTransition.from_state_id == order.current_state_id,
            WorkflowTransition.to_state_id == to_state_id,
        )
    )
    if transition is None:
        allowed = ", ".join(s.label for s in allowed_next_states(db, order)) or "none"
        raise TransitionError(
            f"Transition from '{order.current_state.label}' to that state is not allowed. Allowed: {allowed}"
        )

    from_state = order.current_state
    to_state = db.get(WorkflowState, to_state_id)
    now = utcnow()
    duration = (now - order.state_entered_at).total_seconds()

    order.current_state_id = to_state.id
    order.state_entered_at = now
    order.sla_deadline = _sla_deadline_for(to_state)
    order.sla_breached = False
    if to_state.is_terminal:
        order.is_closed = True
        order.closed_at = now

    db.add(OrderEvent(
        order_id=order.id,
        event_type="transition",
        from_state_key=from_state.key,
        to_state_key=to_state.key,
        actor_name=actor_name,
        duration_seconds=duration,
    ))
    db.commit()
    db.refresh(order)
    return order

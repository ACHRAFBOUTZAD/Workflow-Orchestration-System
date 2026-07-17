from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..models import Order, User, Workflow, utcnow


def _open_order_counts(db: Session) -> dict[int, int]:
    rows = db.execute(
        select(Order.assigned_to_id, func.count(Order.id))
        .where(Order.is_closed.is_(False), Order.assigned_to_id.is_not(None))
        .group_by(Order.assigned_to_id)
    ).all()
    return {user_id: count for user_id, count in rows}


def pick_agent(db: Session, workflow: Workflow) -> User | None:
    """Pick an agent for a new order according to the workflow's assignment strategy.

    Returns None when every active agent is at capacity (order stays unassigned).
    """
    agents = db.scalars(
        select(User).where(User.is_active.is_(True), User.role == "agent")
    ).all()
    if not agents:
        return None

    counts = _open_order_counts(db)
    available = [a for a in agents if counts.get(a.id, 0) < a.capacity]
    if not available:
        return None

    if workflow.assignment_strategy == "round_robin":
        # The agent assigned least recently goes next (never-assigned first).
        never = datetime.min.replace(tzinfo=timezone.utc)
        chosen = min(available, key=lambda a: a.last_assigned_at or never)
    else:  # least_loaded (default)
        chosen = min(available, key=lambda a: counts.get(a.id, 0))

    chosen.last_assigned_at = utcnow()
    return chosen

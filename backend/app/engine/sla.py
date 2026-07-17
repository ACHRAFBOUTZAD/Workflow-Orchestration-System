"""SLA watcher: finds orders that blew past their state deadline and escalates them."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Order, OrderEvent, utcnow


def scan_breaches(db: Session) -> list[Order]:
    """Mark newly-breached orders, escalate their priority, and return them."""
    now = utcnow()
    breached = db.scalars(
        select(Order).where(
            Order.is_closed.is_(False),
            Order.sla_breached.is_(False),
            Order.sla_deadline.is_not(None),
            Order.sla_deadline < now,
        )
    ).all()

    for order in breached:
        order.sla_breached = True
        order.priority = "urgent"
        db.add(OrderEvent(
            order_id=order.id,
            event_type="sla_breach",
            from_state_key=order.current_state.key,
            actor_name="sla-watcher",
            note=f"SLA breached in state '{order.current_state.label}' — escalated to urgent",
        ))

    if breached:
        db.commit()
        for order in breached:
            db.refresh(order)
    return breached

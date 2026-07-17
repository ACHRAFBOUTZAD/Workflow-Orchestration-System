from datetime import timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, OrderEvent, User, WorkflowState, utcnow

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("")
def analytics(db: Session = Depends(get_db)):
    now = utcnow()
    day_ago = now - timedelta(hours=24)

    # ---- Summary ----
    open_orders = db.scalar(select(func.count(Order.id)).where(Order.is_closed.is_(False))) or 0
    closed_orders = db.scalar(select(func.count(Order.id)).where(Order.is_closed.is_(True))) or 0
    orders_24h = db.scalar(select(func.count(Order.id)).where(Order.created_at >= day_ago)) or 0
    breached_total = db.scalar(select(func.count(Order.id)).where(Order.sla_breached.is_(True))) or 0
    total_orders = open_orders + closed_orders

    avg_cycle_seconds = db.scalar(
        select(func.avg(func.extract("epoch", Order.closed_at - Order.created_at)))
        .where(Order.is_closed.is_(True))
    )

    # ---- Avg time spent per state (bottleneck detection) ----
    duration_rows = db.execute(
        select(
            OrderEvent.from_state_key,
            func.avg(OrderEvent.duration_seconds),
            func.count(OrderEvent.id),
        )
        .where(OrderEvent.event_type == "transition", OrderEvent.duration_seconds.is_not(None))
        .group_by(OrderEvent.from_state_key)
    ).all()

    labels = {
        key: (label, color, position)
        for key, label, color, position in db.execute(
            select(WorkflowState.key, WorkflowState.label, WorkflowState.color, WorkflowState.position)
        ).all()
    }
    state_durations = sorted(
        (
            {
                "state_key": key,
                "state_label": labels.get(key, (key, "#64748b", 99))[0],
                "color": labels.get(key, (key, "#64748b", 99))[1],
                "position": labels.get(key, (key, "#64748b", 99))[2],
                "avg_minutes": round((avg or 0) / 60, 2),
                "transitions": count,
            }
            for key, avg, count in duration_rows
        ),
        key=lambda r: r["position"],
    )

    # ---- Hourly throughput, last 24h ----
    created_by_hour = dict(
        db.execute(
            select(func.date_trunc("hour", Order.created_at), func.count(Order.id))
            .where(Order.created_at >= day_ago)
            .group_by(func.date_trunc("hour", Order.created_at))
        ).all()
    )
    closed_by_hour = dict(
        db.execute(
            select(func.date_trunc("hour", Order.closed_at), func.count(Order.id))
            .where(Order.closed_at >= day_ago)
            .group_by(func.date_trunc("hour", Order.closed_at))
        ).all()
    )
    throughput = []
    hour_cursor = now.replace(minute=0, second=0, microsecond=0) - timedelta(hours=23)
    for i in range(24):
        h = hour_cursor + timedelta(hours=i)
        throughput.append({
            "hour": h.isoformat(),
            "created": created_by_hour.get(h, 0),
            "closed": closed_by_hour.get(h, 0),
        })

    # ---- Agent performance ----
    agent_rows = db.execute(
        select(
            User.name,
            func.count(Order.id).filter(Order.is_closed.is_(False)),
            func.count(Order.id).filter(Order.is_closed.is_(True)),
            func.count(Order.id).filter(Order.sla_breached.is_(True)),
        )
        .join(Order, Order.assigned_to_id == User.id, isouter=True)
        .where(User.role == "agent", User.is_active.is_(True))
        .group_by(User.id, User.name)
        .order_by(User.name)
    ).all()
    agent_performance = [
        {"name": name, "open": open_, "closed": closed, "breaches": breaches}
        for name, open_, closed, breaches in agent_rows
    ]

    return {
        "summary": {
            "open_orders": open_orders,
            "closed_orders": closed_orders,
            "orders_24h": orders_24h,
            "avg_cycle_minutes": round(avg_cycle_seconds / 60, 1) if avg_cycle_seconds else None,
            "sla_breached_total": breached_total,
            "sla_breach_rate": round(breached_total / total_orders * 100, 1) if total_orders else 0.0,
        },
        "state_durations": state_durations,
        "throughput": throughput,
        "agent_performance": agent_performance,
    }

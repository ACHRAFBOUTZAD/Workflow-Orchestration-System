from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, User
from ..schemas import AgentWorkload

router = APIRouter(prefix="/api/agents", tags=["agents"])


@router.get("", response_model=list[AgentWorkload])
def list_agents(db: Session = Depends(get_db)):
    counts = dict(
        db.execute(
            select(Order.assigned_to_id, func.count(Order.id))
            .where(Order.is_closed.is_(False), Order.assigned_to_id.is_not(None))
            .group_by(Order.assigned_to_id)
        ).all()
    )
    users = db.scalars(select(User).where(User.is_active.is_(True)).order_by(User.name)).all()
    return [
        AgentWorkload(
            id=u.id, name=u.name, role=u.role, capacity=u.capacity,
            is_active=u.is_active, open_orders=counts.get(u.id, 0),
        )
        for u in users
    ]

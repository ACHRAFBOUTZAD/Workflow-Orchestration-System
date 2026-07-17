from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..engine.state_machine import (
    TransitionError,
    create_order,
    serialize_order,
    transition_order,
)
from ..models import Order, OrderEvent, User, Workflow
from ..schemas import AssignRequest, EventOut, OrderCreate, OrderOut, TransitionRequest
from ..ws import manager

router = APIRouter(prefix="/api/orders", tags=["orders"])


def _get_order(db: Session, order_id: int) -> Order:
    order = db.get(Order, order_id)
    if order is None:
        raise HTTPException(404, "Order not found")
    return order


@router.get("", response_model=list[OrderOut])
def list_orders(
    include_closed: bool = False,
    workflow_id: int | None = None,
    db: Session = Depends(get_db),
):
    query = (
        select(Order)
        .options(selectinload(Order.current_state), selectinload(Order.assignee))
        .order_by(Order.created_at.desc())
    )
    if not include_closed:
        query = query.where(Order.is_closed.is_(False))
    else:
        query = query.limit(200)
    if workflow_id is not None:
        query = query.where(Order.workflow_id == workflow_id)
    return db.scalars(query).all()


@router.post("", response_model=OrderOut, status_code=201)
async def create_order_endpoint(payload: OrderCreate, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, payload.workflow_id)
    if workflow is None:
        raise HTTPException(404, "Workflow not found")
    try:
        order = create_order(
            db, workflow,
            customer_name=payload.customer_name,
            total_amount=payload.total_amount,
            priority=payload.priority,
            items_summary=payload.items_summary,
            actor_name="operator",
        )
    except TransitionError as e:
        raise HTTPException(422, str(e))
    await manager.broadcast("order.created", serialize_order(order))
    return order


@router.post("/{order_id}/transition", response_model=OrderOut)
async def transition_endpoint(order_id: int, payload: TransitionRequest, db: Session = Depends(get_db)):
    order = _get_order(db, order_id)
    try:
        order = transition_order(db, order, payload.to_state_id, actor_name=payload.actor_name)
    except TransitionError as e:
        raise HTTPException(422, str(e))
    await manager.broadcast("order.updated", serialize_order(order))
    return order


@router.post("/{order_id}/assign", response_model=OrderOut)
async def assign_endpoint(order_id: int, payload: AssignRequest, db: Session = Depends(get_db)):
    order = _get_order(db, order_id)
    if payload.user_id is not None:
        user = db.get(User, payload.user_id)
        if user is None:
            raise HTTPException(404, "User not found")
        order.assigned_to_id = user.id
        note = f"Manually assigned to {user.name}"
    else:
        order.assigned_to_id = None
        note = "Unassigned"
    db.add(OrderEvent(order_id=order.id, event_type="assigned", actor_name="operator", note=note))
    db.commit()
    db.refresh(order)
    await manager.broadcast("order.updated", serialize_order(order))
    return order


@router.get("/{order_id}/events", response_model=list[EventOut])
def order_events(order_id: int, db: Session = Depends(get_db)):
    _get_order(db, order_id)
    return db.scalars(
        select(OrderEvent).where(OrderEvent.order_id == order_id).order_by(OrderEvent.created_at)
    ).all()

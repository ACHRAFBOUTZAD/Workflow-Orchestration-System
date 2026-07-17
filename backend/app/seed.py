from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import User, Workflow, WorkflowState, WorkflowTransition


def seed(db: Session) -> None:
    if db.scalar(select(Workflow.id).limit(1)) is not None:
        return

    agents = [
        User(name="Amina Belkacem", role="agent", capacity=8),
        User(name="Youssef Mansouri", role="agent", capacity=8),
        User(name="Sara El Idrissi", role="agent", capacity=10),
        User(name="Karim Toumi", role="agent", capacity=6),
        User(name="Nadia Berrada", role="supervisor", capacity=20),
    ]
    db.add_all(agents)

    wf = Workflow(name="E-commerce Order Fulfillment", order_type="standard", assignment_strategy="least_loaded")

    new = WorkflowState(key="new", label="New", position=0, color="#3b82f6", sla_minutes=15, is_initial=True)
    payment = WorkflowState(key="payment_verified", label="Payment Verified", position=1, color="#8b5cf6", sla_minutes=30)
    preparing = WorkflowState(key="preparing", label="Preparing", position=2, color="#f59e0b", sla_minutes=45)
    qc = WorkflowState(key="quality_check", label="Quality Check", position=3, color="#06b6d4", sla_minutes=20)
    delivery = WorkflowState(key="out_for_delivery", label="Out for Delivery", position=4, color="#10b981", sla_minutes=90)
    delivered = WorkflowState(key="delivered", label="Delivered", position=5, color="#22c55e", is_terminal=True)
    cancelled = WorkflowState(key="cancelled", label="Cancelled", position=6, color="#ef4444", is_terminal=True)

    wf.states = [new, payment, preparing, qc, delivery, delivered, cancelled]

    def t(a: WorkflowState, b: WorkflowState) -> WorkflowTransition:
        return WorkflowTransition(from_state=a, to_state=b)

    wf.transitions = [
        t(new, payment),
        t(payment, preparing),
        t(preparing, qc),
        t(qc, delivery),
        t(qc, preparing),        # rework: failed quality check
        t(delivery, delivered),
        # cancellation is allowed before the order leaves the warehouse
        t(new, cancelled),
        t(payment, cancelled),
        t(preparing, cancelled),
    ]

    db.add(wf)
    db.commit()

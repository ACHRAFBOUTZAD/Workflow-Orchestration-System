from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Order, Workflow, WorkflowState, WorkflowTransition
from ..schemas import WorkflowIn, WorkflowOut

router = APIRouter(prefix="/api/workflows", tags=["workflows"])


@router.get("", response_model=list[WorkflowOut])
def list_workflows(db: Session = Depends(get_db)):
    return db.scalars(select(Workflow)).all()


@router.get("/{workflow_id}", response_model=WorkflowOut)
def get_workflow(workflow_id: int, db: Session = Depends(get_db)):
    workflow = db.get(Workflow, workflow_id)
    if workflow is None:
        raise HTTPException(404, "Workflow not found")
    return workflow


def _build_graph(workflow: Workflow, payload: WorkflowIn) -> None:
    """Replace a workflow's states/transitions from editor payload (client_id based)."""
    initials = [s for s in payload.states if s.is_initial]
    if len(initials) != 1:
        raise HTTPException(422, "Workflow must have exactly one initial state")

    id_map: dict[str, WorkflowState] = {}
    for s in payload.states:
        state = WorkflowState(
            key=s.key, label=s.label, position=s.position, color=s.color,
            sla_minutes=s.sla_minutes, is_initial=s.is_initial, is_terminal=s.is_terminal,
        )
        id_map[s.client_id] = state
        workflow.states.append(state)

    for t in payload.transitions:
        if t.from_client_id not in id_map or t.to_client_id not in id_map:
            raise HTTPException(422, f"Transition references unknown state '{t.from_client_id}' or '{t.to_client_id}'")
        workflow.transitions.append(WorkflowTransition(
            from_state=id_map[t.from_client_id],
            to_state=id_map[t.to_client_id],
        ))


@router.post("", response_model=WorkflowOut, status_code=201)
def create_workflow(payload: WorkflowIn, db: Session = Depends(get_db)):
    workflow = Workflow(
        name=payload.name,
        order_type=payload.order_type,
        assignment_strategy=payload.assignment_strategy,
    )
    _build_graph(workflow, payload)
    db.add(workflow)
    db.commit()
    db.refresh(workflow)
    return workflow


@router.put("/{workflow_id}", response_model=WorkflowOut)
def update_workflow(workflow_id: int, payload: WorkflowIn, db: Session = Depends(get_db)):
    """Publish a new version: the old workflow is deactivated (its closed orders keep
    referencing its states for history), and a fresh active workflow is created."""
    old = db.get(Workflow, workflow_id)
    if old is None:
        raise HTTPException(404, "Workflow not found")

    has_open = db.scalar(
        select(Order.id).where(Order.workflow_id == workflow_id, Order.is_closed.is_(False)).limit(1)
    )
    if has_open is not None:
        raise HTTPException(409, "Cannot edit a workflow while it has open orders. Close or purge them first.")

    old.is_active = False
    new = Workflow(
        name=payload.name,
        order_type=payload.order_type,
        assignment_strategy=payload.assignment_strategy,
    )
    _build_graph(new, payload)
    db.add(new)
    db.commit()
    db.refresh(new)
    return new

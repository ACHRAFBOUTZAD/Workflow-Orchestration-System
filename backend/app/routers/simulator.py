from fastapi import APIRouter

from ..engine.simulator import sim_state
from ..schemas import SimulatorConfig

router = APIRouter(prefix="/api/simulator", tags=["simulator"])


@router.get("")
def get_simulator():
    return sim_state.as_dict()


@router.post("")
def configure_simulator(config: SimulatorConfig):
    sim_state.enabled = config.enabled
    sim_state.orders_per_minute = max(0.0, min(config.orders_per_minute, 60.0))
    sim_state.auto_advance = config.auto_advance
    return sim_state.as_dict()

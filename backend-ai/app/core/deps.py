"""FastAPI dependencies for MedAtlas AI."""

from fastapi import Depends

from app.core.settings import Settings, get_settings
from app.services.health import HealthService


def get_health_service(settings: Settings = Depends(get_settings)) -> HealthService:
    """Return the health service instance."""
    return HealthService(settings=settings)

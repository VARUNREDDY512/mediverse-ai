"""Schemas for MedAtlas AI."""

from app.schemas.common import ErrorResponse
from app.schemas.health import HealthResponse, ServiceStatus

__all__ = ["ErrorResponse", "HealthResponse", "ServiceStatus"]

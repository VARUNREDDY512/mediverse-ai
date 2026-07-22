"""Health and status schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ServiceStatus(BaseModel):
    """Status of a service dependency."""

    model_config = ConfigDict(populate_by_name=True)

    name: str
    status: str
    detail: str | None = None


class HealthResponse(BaseModel):
    """Health check response."""

    model_config = ConfigDict(populate_by_name=True)

    status: str
    service: str
    version: str
    environment: str
    timestamp: datetime
    request_id: str | None = None
    dependencies: list[ServiceStatus] = Field(default_factory=list)

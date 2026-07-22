"""Health service for the FastAPI scaffold."""

from __future__ import annotations

from datetime import datetime, timezone

from app.core.settings import Settings
from app.schemas.health import HealthResponse, ServiceStatus


class HealthService:
    """Build standardized health responses."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def build_health_response(
        self,
        *,
        environment: str,
        service_name: str,
        version: str,
        request_id: str | None,
        timestamp: datetime | None = None,
    ) -> HealthResponse:
        current_time = timestamp or datetime.now(timezone.utc)
        return HealthResponse(
            status="healthy",
            service=service_name,
            version=version,
            environment=environment,
            timestamp=current_time,
            request_id=request_id,
            dependencies=[
                ServiceStatus(name="api", status="healthy", detail="Application running"),
            ],
        )

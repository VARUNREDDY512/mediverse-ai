"""Health endpoints for MedAtlas AI."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request

from app.core.deps import get_health_service
from app.core.settings import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.health import HealthService

router = APIRouter(prefix="/health", tags=["health"])


@router.get(
    "",
    response_model=HealthResponse,
    summary="Health Check",
    description="Return service health, version, and environment details.",
)
async def health_check(
    request: Request,
    health_service: HealthService = Depends(get_health_service),
    settings: Settings = Depends(get_settings),
) -> HealthResponse:
    return health_service.build_health_response(
        environment=settings.environment,
        service_name=settings.service_name,
        version=settings.version,
        request_id=getattr(request.state, "request_id", None),
        timestamp=datetime.now(timezone.utc),
    )


@router.get(
    "/live",
    summary="Liveness Probe",
    description="Return a simple liveness response for container orchestration.",
)
async def liveness_probe() -> dict[str, str]:
    return {"status": "alive"}


@router.get(
    "/ready",
    summary="Readiness Probe",
    description="Return a simple readiness response for container orchestration.",
)
async def readiness_probe() -> dict[str, str]:
    return {"status": "ready"}

"""Health check endpoints."""

from fastapi import APIRouter, Depends
from datetime import datetime
from app.core.logger import logger
from app.schemas.health import HealthResponse, ServiceStatus
from app.services.health_check import HealthCheckService

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health Check",
    description="Check overall service health and dependencies",
)
async def health_check(health_service: HealthCheckService = Depends()) -> HealthResponse:
    """
    Health check endpoint.

    Returns status of all service dependencies:
    - PostgreSQL database
    - Redis cache
    - External LLM APIs (optional)
    - Vector database (optional)
    """
    logger.info("Health check requested")

    services = await health_service.check_all()

    # Determine overall status
    statuses = [service.status for service in services.values()]
    if all(s == "healthy" for s in statuses):
        overall_status = "healthy"
    elif any(s == "unhealthy" for s in statuses):
        overall_status = "unhealthy"
    else:
        overall_status = "degraded"

    return HealthResponse(
        status=overall_status,
        timestamp=datetime.utcnow(),
        version="0.1.0",
        environment="development",
        services=services,
        metadata={"checked_at": datetime.utcnow().isoformat()},
    )


@router.get(
    "/health/live",
    summary="Liveness Probe",
    description="Kubernetes liveness probe - returns 200 if service is running",
)
async def liveness_probe():
    """Liveness probe for Kubernetes."""
    return {"status": "alive"}


@router.get(
    "/health/ready",
    summary="Readiness Probe",
    description="Kubernetes readiness probe - returns 200 if service is ready to accept traffic",
)
async def readiness_probe(health_service: HealthCheckService = Depends()):
    """Readiness probe for Kubernetes."""
    services = await health_service.check_critical()
    
    if all(service.status == "healthy" for service in services.values()):
        return {"status": "ready"}
    
    return {"status": "not_ready", "services": services}, 503

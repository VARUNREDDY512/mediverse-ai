"""FastAPI application factory for MedAtlas AI."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.router import api_router
from app.api.v1.endpoints.health import router as health_router
from app.core.logging import configure_logging, logger
from app.core.openapi import API_TAGS
from app.core.settings import get_settings
from app.schemas.common import ErrorResponse


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""

    settings = get_settings()
    configure_logging()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        logger.info(
            "Starting MedAtlas AI Service",
            extra={"request_id": None, "environment": settings.environment},
        )
        logger.info("Loaded configuration snapshot", extra={"request_id": None})
        yield
        logger.info("Shutting down MedAtlas AI Service")

    app = FastAPI(
        title=settings.service_name,
        description="FastAPI microservice for MedAtlas AI orchestration and health checks.",
        version=settings.version,
        openapi_url=settings.openapi_url,
        docs_url=settings.docs_url,
        redoc_url=settings.redoc_url,
        openapi_tags=API_TAGS,
        lifespan=lifespan,
    )

    # Root-level health probes for container orchestration.
    app.include_router(health_router)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def add_request_id(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(request: Request, exc: RequestValidationError):
        request_id = getattr(request.state, "request_id", None)
        return JSONResponse(
            status_code=422,
            content=ErrorResponse(
                error="ValidationError",
                message="Request validation failed",
                code="VALIDATION_ERROR",
                request_id=request_id,
            ).model_dump(),
        )

    @app.exception_handler(Exception)
    async def generic_exception_handler(request: Request, exc: Exception):
        request_id = getattr(request.state, "request_id", None)
        logger.exception(
            "Unhandled exception",
            extra={"request_id": request_id, "path": request.url.path},
        )
        return JSONResponse(
            status_code=500,
            content=ErrorResponse(
                error="InternalServerError",
                message="An unexpected error occurred",
                code="INTERNAL_ERROR",
                request_id=request_id,
            ).model_dump(),
        )

    @app.get("/", tags=["info"])
    async def root() -> dict[str, str]:
        return {
            "service": settings.service_name,
            "version": settings.version,
            "status": "running",
            "docs": settings.docs_url,
        }

    app.include_router(api_router)
    logger.info(
        "FastAPI application configured",
        extra={"request_id": None, "openapi_url": settings.openapi_url},
    )
    return app


app = create_app()

"""Entry point for MedAtlas AI service."""

from __future__ import annotations

import uvicorn

from app.core.logging import logger
from app.core.settings import get_settings


if __name__ == "__main__":
    settings = get_settings()
    logger.info("Starting uvicorn server")
    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        workers=settings.workers,
        reload=False,
        log_config=None,
    )

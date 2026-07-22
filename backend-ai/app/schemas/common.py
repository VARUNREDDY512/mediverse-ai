"""Common API schemas for MedAtlas AI."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict


class ErrorResponse(BaseModel):
    """Standard error payload."""

    model_config = ConfigDict(populate_by_name=True)

    error: str
    message: str
    code: str | None = None
    request_id: str | None = None

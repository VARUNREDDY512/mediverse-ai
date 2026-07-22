"""Error response schemas."""

from pydantic import BaseModel
from typing import Optional, Dict, Any, List


class ValidationError(BaseModel):
    """Validation error details."""

    field: str
    message: str
    code: Optional[str] = None


class ErrorResponse(BaseModel):
    """Standardized error response."""

    error: str
    code: str
    message: str
    status_code: int
    timestamp: Optional[str] = None
    trace_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    validation_errors: Optional[List[ValidationError]] = None

    class Config:
        json_schema_extra = {
            "example": {
                "error": "BadRequest",
                "code": "INVALID_INPUT",
                "message": "The provided input is invalid",
                "status_code": 400,
                "timestamp": "2024-01-20T10:30:00Z",
                "trace_id": "req_123456",
                "validation_errors": [
                    {"field": "patient_id", "message": "Invalid UUID format", "code": "UUID_ERROR"}
                ],
            }
        }

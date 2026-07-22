"""Base request/response schemas for all AI tools."""

from pydantic import BaseModel, Field
from typing import Optional, Dict, Any, List
from datetime import datetime


class ToolRequest(BaseModel):
    """Base request schema for all AI tools."""

    patient_id: Optional[str] = Field(None, description="Patient UUID")
    user_id: Optional[str] = Field(None, description="User UUID")
    session_id: Optional[str] = Field(None, description="Session UUID")
    trace_id: Optional[str] = Field(None, description="Trace ID for logging")
    context: Optional[Dict[str, Any]] = Field(None, description="Additional context")


class ToolResponse(BaseModel):
    """Base response schema for all AI tools."""

    status: str = Field(..., description="'success' or 'error'")
    tool: str = Field(..., description="Tool name that executed")
    confidence: Optional[float] = Field(None, description="Confidence score 0-1")
    data: Optional[Dict[str, Any]] = Field(None, description="Structured response data")
    explanation: Optional[str] = Field(None, description="Human-readable explanation")
    recommendations: Optional[List[str]] = Field(None, description="Follow-up recommendations")
    citations: Optional[List[str]] = Field(None, description="Source citations")
    emergency: bool = Field(False, description="Emergency flag for triage")
    timestamp: datetime = Field(default_factory=datetime.utcnow)
    execution_time_ms: Optional[float] = Field(None, description="Execution time in ms")
    error: Optional[str] = Field(None, description="Error message if status='error'")

    class Config:
        json_schema_extra = {
            "example": {
                "status": "success",
                "tool": "history_retrieval",
                "confidence": 0.95,
                "data": {"history": "Patient has allergy to penicillin"},
                "explanation": "Retrieved from patient medical history",
                "recommendations": ["Check for alternative antibiotics"],
                "citations": ["history_2024-01-15", "allergy_record_2023"],
                "emergency": False,
                "timestamp": "2024-01-20T10:30:00Z",
                "execution_time_ms": 145.2,
            }
        }

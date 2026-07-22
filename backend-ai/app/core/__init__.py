"""Core modules for MedAtlas AI."""

from .config import settings
from .logger import get_logger, logger

__all__ = ["settings", "get_logger", "logger"]

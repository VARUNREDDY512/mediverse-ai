"""Backwards-compatible configuration imports."""

from app.core.settings import Settings, get_settings

settings = get_settings()
env = settings

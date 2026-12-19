from fastapi.testclient import TestClient

from mediverse_api.main import create_app


def test_health():
    with TestClient(create_app()) as client:
        response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "mediverse-api"}


def test_openapi_exposes_health():
    with TestClient(create_app()) as client:
        schema = client.get("/openapi.json").json()
    assert "/health" in schema["paths"]

# MedAtlas AI Service

FastAPI microservice scaffold for the MedAtlas AI platform.

This repository currently includes only the production-ready service foundation:
- Python 3.12 runtime
- FastAPI application factory
- Dependency injection via FastAPI `Depends`
- Environment-based settings
- Structured logging
- Health endpoints
- OpenAPI documentation
- Docker support
- Lint configuration

No business logic is implemented yet.

## Layout

```
backend-ai/
├── app/
│   ├── api/
│   │   └── v1/
│   │       └── endpoints/
│   │           └── health.py
│   ├── core/
│   │   ├── settings.py
│   │   ├── logging.py
│   │   ├── deps.py
│   │   └── openapi.py
│   ├── db/
│   │   └── session.py
│   ├── models/
│   ├── schemas/
│   │   ├── common.py
│   │   └── health.py
│   ├── services/
│   │   └── health.py
│   └── main.py
├── tests/
│   └── test_health.py
├── Dockerfile
├── pyproject.toml
├── requirements.txt
├── .env.example
└── README.md
```

## Quick Start

```bash
cd backend-ai
cp .env.example .env
python -m pip install -r requirements.txt
python main.py
```

The service will be available at `http://localhost:8000`.

## Endpoints

- `GET /` - service metadata
- `GET /health` - health snapshot
- `GET /health/live` - liveness probe
- `GET /health/ready` - readiness probe

Versioned endpoints are also available under `GET /api/v1/health`.

## Documentation

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- OpenAPI JSON: `http://localhost:8000/openapi.json`

## Development Checks

```bash
pytest
ruff check app tests
python -m mypy app
```

## Docker

```bash
docker build -t backend-ai .
docker run --rm -p 8000:8000 --env-file .env backend-ai
```

## Next Phase

After approval, the next step is to add the first AI tool contracts and request/response schemas.

### Docker (Codespaces / Staging)

```bash
docker build -t medatlas-ai .
docker run -p 8000:8000 --env-file .env medatlas-ai
```

### Production Considerations

- Use production-grade database (PostgreSQL managed service)
- Enable HTTPS/TLS
- Implement rate limiting
- Add request authentication
- Set up monitoring and alerting
- Use environment-based secrets management (AWS Secrets Manager, HashiCorp Vault)
- Enable structured audit logging
- Implement graceful shutdown
- Use Kubernetes for orchestration

## Troubleshooting

### Service won't start

**Check logs:**
```bash
docker-compose logs ai
# or
python main.py
```

**Common issues:**
- `DATABASE_URL` not set correctly
- PostgreSQL not running
- Port 8000 already in use

### Database connection errors

**Verify PostgreSQL is running:**
```bash
docker-compose exec postgres psql -U app_user -d medatlas_ai -c "SELECT 1;"
```

**Create database manually:**
```sql
CREATE DATABASE medatlas_ai;
CREATE DATABASE medatlas_vectors;
```

### LLM API errors

**Missing API keys:**
```bash
# Set your keys
export OPENAI_API_KEY=sk-...
export ANTHROPIC_API_KEY=sk-ant-...
```

**Check LLM connectivity:**
```bash
curl https://api.openai.com/v1/models \
  -H "Authorization: Bearer $OPENAI_API_KEY"
```

## Security

- ✅ JWT-based authentication
- ✅ Role-based access control (RBAC)
- ✅ Request ID tracking for audit logs
- ✅ CORS configuration
- ✅ Environment-based secrets

For production deployments:
- Use HTTPS
- Enable request rate limiting
- Implement API key rotation
- Encrypt sensitive data at rest
- Use network isolation for services
- Implement comprehensive audit logging

## Contributing

This is a single-developer student project. For contributions:
1. Create feature branches
2. Add tests for new endpoints
3. Update this README
4. Follow PEP 8 style guide

## License

Internal project — not yet licensed.

## Support

For issues or questions:
- Check logs: `docker-compose logs ai`
- Review API docs: http://localhost:8000/docs
- Consult the main [README](../README.md)

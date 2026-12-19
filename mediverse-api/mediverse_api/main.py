import os

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel, Field

from .corpus import generate_corpus, search_documents


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    limit: int = Field(default=5, ge=1, le=50)


class AnalysisRequest(BaseModel):
    text: str = Field(min_length=1, max_length=10000)


def create_app() -> FastAPI:
    app = FastAPI(title="Mediverse AI", version="0.1.0")
    patients, documents = generate_corpus()
    dsn = os.getenv('MEDIVERSE_DATABASE_URL')

    def patient_or_404(patient_id: str) -> dict:
        for patient in patients:
            if patient['id'] == patient_id:
                return patient
        raise HTTPException(404, 'Synthetic patient not found')

    def document_or_404(document_id: str) -> dict:
        for document in documents:
            if document['id'] == document_id:
                return document
        raise HTTPException(404, 'Synthetic document not found')

    def search(request: SearchRequest, patient_id: str | None = None) -> list[dict]:
        try:
            if dsn:
                from .pgvector_store import search as pg_search
                return pg_search(dsn, request.query, request.limit, patient_id)
            return search_documents(request.query, documents, request.limit, patient_id)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        return {"status": "ok", "service": "mediverse-api"}

    @app.get('/api/patients', tags=['synthetic patients'])
    def list_patients():
        return patients

    @app.get('/api/patients/{patient_id}', tags=['synthetic patients'])
    def get_patient(patient_id: str):
        return patient_or_404(patient_id)

    @app.get('/api/patients/{patient_id}/fhir', tags=['synthetic patients'])
    def get_fhir(patient_id: str):
        return patient_or_404(patient_id)['fhir']

    @app.get('/api/patients/{patient_id}/fhir/bundle', tags=['synthetic patients'])
    def fhir_bundle(patient_id: str):
        patient = patient_or_404(patient_id)
        return patient['fhir_bundle']

    @app.get('/api/patients/{patient_id}/documents', tags=['documents'])
    def patient_documents(patient_id: str):
        patient_or_404(patient_id)
        return [doc for doc in documents if doc['patient_id'] == patient_id]

    @app.get('/api/documents', tags=['documents'])
    def list_documents(offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100)):
        return documents[offset:offset + limit]

    @app.get('/api/documents/{document_id}', tags=['documents'])
    def get_document(document_id: str):
        return document_or_404(document_id)

    @app.post('/api/search', tags=['retrieval'])
    def search_all(request: SearchRequest):
        return search(request)

    @app.post('/api/patients/{patient_id}/search', tags=['retrieval'])
    def search_patient(patient_id: str, request: SearchRequest):
        patient_or_404(patient_id)
        return search(request, patient_id)

    @app.post('/api/documents/analyze', tags=['analysis'])
    def analyze(request: AnalysisRequest):
        from .corpus import TOPICS
        return {'matched_topics': [topic for topic in TOPICS if topic in request.text.lower()],
                'method': 'keyword baseline'}

    @app.get('/api/documents/{document_id}/analysis', tags=['analysis'])
    def analyze_document(document_id: str):
        return analyze(AnalysisRequest(text=document_or_404(document_id)['text']))

    @app.get('/api/patients/{patient_id}/summary', tags=['synthetic patients'])
    def patient_summary(patient_id: str):
        patient = patient_or_404(patient_id)
        return {'patient_id': patient_id, 'recorded_topic': patient['condition'],
                'document_count': sum(d['patient_id'] == patient_id for d in documents)}

    @app.post('/api/patients/{patient_id}/context', tags=['retrieval'])
    def extract_context(patient_id: str, request: SearchRequest):
        patient_or_404(patient_id)
        from .rag import build_context_graph
        graph = build_context_graph(lambda query, limit, pid: search(
            SearchRequest(query=query, limit=limit), pid))
        result = graph.invoke({'patient_id': patient_id, 'query': request.query, 'limit': request.limit})
        return {'patient_id': patient_id, 'context': result['context'], 'source_ids': result['source_ids']}

    return app


app = create_app()

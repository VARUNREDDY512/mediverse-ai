from fastapi.testclient import TestClient

from mediverse_api.main import create_app


def test_synthetic_routes(monkeypatch):
    monkeypatch.delenv('MEDIVERSE_DATABASE_URL', raising=False)
    with TestClient(create_app()) as client:
        pid = 'synthetic-000'
        did = f'{pid}-doc-00'
        assert len(client.get('/api/patients').json()) == 50
        assert client.get(f'/api/patients/{pid}').json()['id'] == pid
        assert client.get(f'/api/patients/{pid}/fhir').json()['resourceType'] == 'Patient'
        assert client.get(f'/api/patients/{pid}/fhir/bundle').json()['resourceType'] == 'Bundle'
        assert len(client.get(f'/api/patients/{pid}/documents').json()) == 10
        assert len(client.get('/api/documents?limit=2').json()) == 2
        assert client.get(f'/api/documents/{did}').json()['id'] == did
        assert client.get(f'/api/documents/{did}/analysis').json()['matched_topics']
        assert client.post('/api/documents/analyze', json={'text': 'asthma'}).json()['matched_topics'] == ['asthma']
        assert client.post('/api/search', json={'query': 'asthma'}).status_code == 200
        assert client.post(f'/api/patients/{pid}/search', json={'query': 'asthma'}).status_code == 200
        assert client.get(f'/api/patients/{pid}/summary').json()['document_count'] == 10
        result = client.post(f'/api/patients/{pid}/context', json={'query': 'asthma'})
        assert result.status_code == 200 and result.json()['source_ids']
        assert client.get('/api/patients/missing').status_code == 404
        assert client.get('/api/documents/missing').status_code == 404
        assert client.post('/api/search', json={'query': ' '}).status_code == 422
        assert client.get('/api/documents?limit=0').status_code == 422

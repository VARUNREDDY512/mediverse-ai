from unittest.mock import MagicMock, patch

import pytest

from mediverse_api import pgvector_store
from mediverse_api.evaluate import evaluate


def test_seed_uses_all_synthetic_documents():
    connection = MagicMock()
    cursor = connection.cursor.return_value.__enter__.return_value
    with patch('psycopg.connect') as connect:
        connect.return_value.__enter__.return_value = connection
        assert pgvector_store.initialize('test-dsn') == 500
    assert 'CREATE EXTENSION' in connection.execute.call_args.args[0]
    assert len(cursor.executemany.call_args.args[1]) == 500


def test_pg_search_passes_patient_scope_and_vector():
    connection = MagicMock()
    connection.execute.return_value.fetchall.return_value = [{'id': 'doc'}]
    with patch('psycopg.connect') as connect:
        connect.return_value.__enter__.return_value = connection
        assert pgvector_store.search('test-dsn', 'asthma', 3, 'synthetic-000') == [{'id': 'doc'}]
    sql, params = connection.execute.call_args.args
    assert '<=>' in sql and params[1:3] == ('synthetic-000', 'synthetic-000')
    assert len(params[0].strip('[]').split(',')) == 128


@pytest.mark.parametrize('query,limit', [('', 1), ('!!!', 1), ('asthma', 0)])
def test_pg_search_rejects_invalid_input(query, limit):
    with pytest.raises(ValueError):
        pgvector_store.search('unused', query, limit)


def test_local_evaluation(monkeypatch):
    monkeypatch.delenv('MEDIVERSE_DATABASE_URL', raising=False)
    result = evaluate()
    assert result['profiles'] == 50 and result['documents'] == 500
    assert result['context_match_rate'] == 1
    assert result['p95_ms'] >= 0

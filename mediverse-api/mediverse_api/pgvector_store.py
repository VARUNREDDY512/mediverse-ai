"""PostgreSQL/pgvector storage for the synthetic corpus."""
from .corpus import embed, generate_corpus

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS mediverse_demo_documents (
    id text PRIMARY KEY, patient_id text NOT NULL, topic text NOT NULL,
    text text NOT NULL, embedding vector(128) NOT NULL
);
CREATE INDEX IF NOT EXISTS mediverse_demo_embedding_idx
ON mediverse_demo_documents USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS mediverse_demo_patient_idx
ON mediverse_demo_documents (patient_id);
"""


def vector_literal(text: str) -> str:
    return '[' + ','.join(str(value) for value in embed(text)) + ']'


def initialize(dsn: str) -> int:
    import psycopg
    _, documents = generate_corpus()
    with psycopg.connect(dsn) as connection:
        connection.execute(SCHEMA)
        with connection.cursor() as cursor:
            cursor.executemany(
                """INSERT INTO mediverse_demo_documents (id, patient_id, topic, text, embedding)
                VALUES (%s, %s, %s, %s, %s::vector) ON CONFLICT (id) DO UPDATE SET
                patient_id=EXCLUDED.patient_id, topic=EXCLUDED.topic,
                text=EXCLUDED.text, embedding=EXCLUDED.embedding""",
                [(d['id'], d['patient_id'], d['topic'], d['text'], vector_literal(d['text']))
                 for d in documents],
            )
    return len(documents)


def search(dsn: str, query: str, limit: int, patient_id: str | None = None) -> list[dict]:
    import psycopg
    from psycopg.rows import dict_row
    if not query.strip() or not 1 <= limit <= 50 or not any(embed(query)):
        raise ValueError('A searchable query and limit between 1 and 50 are required')
    vector = vector_literal(query)
    with psycopg.connect(dsn, row_factory=dict_row) as connection:
        return connection.execute(
            """SELECT id, patient_id, topic, text, 1 - (embedding <=> %s::vector) AS score
            FROM mediverse_demo_documents WHERE (%s::text IS NULL OR patient_id = %s)
            ORDER BY embedding <=> %s::vector, id LIMIT %s""",
            (vector, patient_id, patient_id, vector, limit),
        ).fetchall()

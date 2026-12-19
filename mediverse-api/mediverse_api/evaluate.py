"""Run a reproducible synthetic retrieval evaluation and latency benchmark."""
import json
import os
from math import ceil
from statistics import median
from time import perf_counter

from .corpus import generate_corpus, search_documents


def evaluate():
    patients, documents = generate_corpus()
    dsn = os.getenv('MEDIVERSE_DATABASE_URL')

    def retrieve(query, patient_id):
        if dsn:
            from .pgvector_store import search
            return search(dsn, query, 3, patient_id)
        return search_documents(query, documents, 3, patient_id)

    for _ in range(3):
        retrieve(patients[0]['condition'], patients[0]['id'])
    timings, correct = [], 0
    for patient in patients:
        condition = patient['fhir_bundle']['entry'][1]['resource']
        query = condition['code']['text']
        start = perf_counter()
        hits = retrieve(query, patient['id'])
        timings.append((perf_counter() - start) * 1000)
        correct += bool(hits and all(hit['patient_id'] == patient['id'] and
                                     hit['topic'] == query for hit in hits))
    global_timings = []
    for patient in patients:
        start = perf_counter()
        retrieve(patient['condition'], None)
        global_timings.append((perf_counter() - start) * 1000)
    return {'backend': 'pgvector' if dsn else 'in-memory hashed tokens',
            'documents': len(documents), 'profiles': len(patients), 'warmup': 3,
            'concurrency': 1, 'top_k': 3, 'context_match_rate': correct / len(patients),
            'median_ms': round(median(timings), 3),
            'p95_ms': round(sorted(timings)[ceil(len(timings) * .95) - 1], 3),
            'global_search_median_ms': round(median(global_timings), 3),
            'global_search_p95_ms': round(sorted(global_timings)[ceil(len(global_timings) * .95) - 1], 3),
            'limitations': 'Synthetic keyword queries and labels; no clinical validation. '
                           'Latency includes connection setup when using PostgreSQL.'}


if __name__ == '__main__':
    print(json.dumps(evaluate(), indent=2))

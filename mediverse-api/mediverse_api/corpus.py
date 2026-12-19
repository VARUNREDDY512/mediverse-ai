"""Deterministic, entirely synthetic demonstration data and retrieval helpers."""
from collections import Counter
from hashlib import sha256
from math import sqrt
import re

DIMENSIONS = 128
TOPICS = ("asthma", "hypertension", "diabetes", "migraine", "arthritis")
ALIASES = {
    'high blood pressure': 'hypertension',
    'high blood sugar': 'diabetes',
    'diabetes mellitus': 'diabetes',
    'asthmatic': 'asthma',
    'migraines': 'migraine',
}


def normalize_concepts(text: str) -> str:
    text = text.lower()
    for phrase, concept in ALIASES.items():
        text = re.sub(r'\b' + re.escape(phrase) + r'\b', concept, text)
    return text


def embed(text: str) -> list[float]:
    """Normalized hashed token counts. Local baseline without a model service."""
    counts = Counter(re.findall(r"[a-z0-9]+", normalize_concepts(text)))
    vector = [0.0] * DIMENSIONS
    for token, count in counts.items():
        slot = int.from_bytes(sha256(token.encode()).digest()[:4], "big") % DIMENSIONS
        vector[slot] += count
    norm = sqrt(sum(value * value for value in vector))
    return [value / norm for value in vector] if norm else vector


def similarity(left: list[float], right: list[float]) -> float:
    return sum(a * b for a, b in zip(left, right, strict=True))


def generate_corpus() -> tuple[list[dict], list[dict]]:
    patients, documents = [], []
    for index in range(50):
        patient_id = f"synthetic-{index:03d}"
        topic = TOPICS[index % len(TOPICS)]
        fhir_patient = {"resourceType": "Patient", "id": patient_id, "active": True,
                        "name": [{"use": "usual", "text": f"Synthetic Patient {index:03d}"}]}
        condition = {"resourceType": "Condition", "id": f"condition-{index:03d}",
                     "subject": {"reference": f"Patient/{patient_id}"},
                     "code": {"text": topic}}
        patients.append({
            "id": patient_id,
            "resourceType": "Patient",
            "condition": topic,
            "fhir": fhir_patient,
            "fhir_bundle": {"resourceType": "Bundle", "type": "collection",
                            "entry": [{"resource": fhir_patient}, {"resource": condition}]},
        })
        for visit in range(10):
            documents.append({
                "id": f"{patient_id}-doc-{visit:02d}", "patient_id": patient_id,
                "topic": topic, "text": f"Synthetic visit {visit + 1} for {patient_id}. "
                f"Recorded condition: {topic}. Follow-up documentation for {topic}.",
            })
    return patients, documents


def search_documents(query: str, documents: list[dict], limit: int = 5,
                     patient_id: str | None = None) -> list[dict]:
    if not query.strip() or not 1 <= limit <= 50:
        raise ValueError("A query and limit between 1 and 50 are required")
    query_vector = embed(query)
    scored = [{**doc, "score": similarity(query_vector, embed(doc["text"]))}
              for doc in documents if patient_id is None or doc["patient_id"] == patient_id]
    return sorted(scored, key=lambda doc: (-doc["score"], doc["id"]))[:limit]

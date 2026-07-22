# MedAtlas AI Architecture

MedAtlas AI is the target evolution of MediChain: a voice-first healthcare copilot where ElevenLabs provides the conversational layer and MedAtlas owns the medical intelligence, orchestration, and security.

## Core Principle

ElevenLabs should never access internal databases, medical documents, or orchestration logic directly.

ElevenLabs handles:
- speech-to-text
- text-to-speech
- turn-taking and interruption handling
- conversation state at the voice layer
- tool invocation through secure webhooks

MedAtlas handles:
- authentication and authorization
- patient record access
- prescription and lab analysis
- RAG retrieval
- AI reasoning and multi-agent orchestration
- audit logging and healthcare security controls

## Target Layers

```text
React UI
  └─ ElevenLabs Healthcare Agents
       └─ Secure webhook/tool calls
            └─ MedAtlas API Gateway
                 ├─ JWT auth + RBAC
                 ├─ Patient history and medical records
                 ├─ Prescription and lab analysis
                 ├─ RAG retrieval and document search
                 ├─ Specialized AI agents
                 └─ Audit logging and policy enforcement
                      ├─ PostgreSQL
                      ├─ Redis
                      ├─ S3 or compatible object storage
                      └─ Vector DB (PgVector, Qdrant, Pinecone, Weaviate)
```

## Responsibilities By Layer

### Presentation Layer

React provides the visual healthcare experience:
- microphone button and continuous voice mode
- live transcription and conversation history
- patient cards, timelines, lab summaries, and recommendation panels
- transparent supporting context for every spoken answer

### Voice Layer

ElevenLabs acts as the voice interface only:
- receives patient speech
- decides when a tool call is needed
- sends secure webhooks to MedAtlas endpoints
- speaks the structured response returned by MedAtlas

### API Layer

The API layer is the control point for all sensitive operations. In the current repository this is still the existing backend, and the long-term target is a FastAPI orchestration service.

It should expose endpoints such as:
- `POST /voice/intent`
- `POST /history/patient`
- `POST /prescription/check`
- `POST /lab/interpret`
- `POST /rag/query`
- `POST /appointments/book`
- `POST /triage/emergency`
- `POST /summary/patient`

Each endpoint should return structured JSON designed for natural-language rendering by ElevenLabs.

### AI Layer

The AI layer coordinates specialist agents rather than one monolithic model:
- Patient History Agent
- Prescription Analysis Agent
- OCR Agent
- Laboratory Analysis Agent
- Medical RAG Agent
- Symptom Assessment Agent
- Appointment Scheduling Agent
- Health Analytics Agent
- Report Summarization Agent
- Insurance Assistance Agent
- Emergency Triage Agent

### Data Layer

MedAtlas should keep sensitive data inside the platform:
- PostgreSQL for structured records
- Redis for sessions, rate limiting, and cache
- S3 for uploaded documents and reports
- Vector database for semantic retrieval and guideline search

## Example Tool Flow

1. Patient says: "Can I take this medicine with my diabetes medication?"
2. ElevenLabs converts speech to text and triggers the prescription tool.
3. MedAtlas authenticates the request and loads the patient context.
4. The prescription agent retrieves current medications, allergies, and relevant medical context.
5. The RAG layer gathers supporting medical evidence.
6. The reasoning layer returns structured JSON with safety guidance, risks, and alternatives.
7. ElevenLabs reads the answer naturally to the patient.

## MVP Scope

The first production-worthy slice should focus on:
- voice conversations
- patient history retrieval
- prescription interaction checking
- lab report explanation
- medical Q&A with RAG
- appointment booking
- patient summaries
- follow-up question generation

## Migration Note

This repository currently contains the MediChain Node/Express implementation. The MedAtlas transition should be incremental:
- keep existing authentication, data, and domain logic stable
- introduce MedAtlas-specific tool endpoints behind the API layer
- add AI orchestration as a separate service boundary when needed
- replace the voice layer independently of backend intelligence

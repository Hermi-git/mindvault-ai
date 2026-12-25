# MindVault AI

MindVault AI is a multi-tenant SaaS platform for turning internal documents into a searchable, AI-powered knowledge base. It uses Retrieval-Augmented Generation (RAG) so responses are grounded in the company data you upload.

## Overview

The application is designed as a decoupled frontend and backend system focused on scalable ingestion, retrieval, and streaming responses.

## Architecture

### High-Level Flow

1. Documents are uploaded to object storage.
2. The FastAPI backend triggers a background Celery job to process them.
3. Files are chunked and converted into embeddings.
4. Embeddings are stored in Pinecone with tenant metadata.
5. User queries are embedded and matched against the vector store.
6. Relevant context is streamed to the LLM for the final response.

### Storage and Retrieval

- Structured application data lives in PostgreSQL.
- Vector embeddings live in Pinecone.
- Queries are filtered by `org_id` to keep tenant data isolated.
- Responses are streamed to the client for a ChatGPT-like experience.

## Tech Stack

- Frontend: Next.js 16, TypeScript, Tailwind CSS, shadcn/ui
- Backend: FastAPI, Celery, Redis
- Database: PostgreSQL, Pinecone
- AI: Gemini (`google-genai`) and OpenAI (`openai`) for answers, a local model for embeddings
- Infrastructure: Docker, AWS S3 or compatible object storage

## Key Features

- Multi-tenant isolation with metadata-based filtering
- Streaming RAG responses for low-latency UX
- Background document ingestion with Celery and Redis
- Smart chunking to preserve semantic context
- Source citations in AI responses, with the file, page and lines where the format has them
- Questions limited to chosen files (`@` in the question box), answered in brief, in detail or as steps
- One-click comparison of two documents: where they agree and where they differ
- A choice of Gemini and OpenAI models for each question, on the workspace's key or a person's own
- A map of the topics documents share, and a notebook of saved answers
- Command palette (`Ctrl+K` or `⌘K`) and keyboard shortcuts (`?`)
- JWT-based authentication

## Why This Architecture

### FastAPI for orchestration

Python has a stronger ecosystem for document processing and AI workflows, while FastAPI handles async request patterns and streaming responses well.

### Chunking strategy

Recursive character splitting with overlap balances retrieval quality and context retention. Smaller chunks improve precision; larger chunks improve continuity but can add noise.

### Shared vector index

Using a single vector index with metadata filtering is more scalable than creating one index per tenant, while still enforcing isolation through `org_id` filtering.

## Getting Started

### Prerequisites

- Node.js 20.9+
- Python 3.11+
- Docker for local Redis and PostgreSQL
- A Gemini or OpenAI API key (or let people add their own in the app)
- Pinecone API key

### Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -e .
copy .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

Uploaded documents are read by a separate worker. Run it in a second terminal:

```bash
celery -A app.infrastructure.celery_app worker -Q default,email
```

### Frontend Setup

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

## Environment Variables

### Backend

- `DATABASE_URL`
- `GEMINI_API_KEY` and `OPENAI_API_KEY` (both optional: people can add their own key in the app)
- `GEMINI_MODEL` and `OPENAI_MODEL`: the models offered on those keys, separated by commas. The first is the default, and Gemini goes first when both keys are set
- `KEY_ENCRYPTION_SECRET`: encrypts the keys people add. `JWT_SECRET` is used when it is empty; changing it means everyone has to add their key again
- `PINECONE_API_KEY`
- `PINECONE_ENVIRONMENT`
- `REDIS_URL`

### Frontend

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_SALES_EMAIL` (optional, shows a contact button on the Enterprise plan)

## Security

MindVault AI is designed with standard SaaS security practices in mind:

- Short-lived JWT access tokens with single-use refresh tokens
- Optional two-step sign-in (TOTP)
- People's own model keys are encrypted in the database and never sent back to the browser
- Strict CORS policies
- Tenant-aware vector filtering

## Project Structure

- `backend/` - API, workers, and backend configuration
- `frontend/` - Client application
- `docs/` - Architecture and supporting documentation

## Documentation

- [Architecture](backend/architecture.md)

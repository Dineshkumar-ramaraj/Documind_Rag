# DocuMind — AI Document Q&A (RAG)

DocuMind is a full-stack Retrieval-Augmented Generation (RAG) web application where users upload PDF documents and ask questions answered strictly from their uploaded documents, complete with inline `[1]`, `[2]` citations and page-level source cards.

All document parsing, chunking, vector retrieval, and prompt orchestration are implemented directly without LangChain, with provider-specific LLM/embedding calls isolated inside `server/src/config/llm.js` and `server/src/services/embedding.service.js` (supporting both **Google Gemini free tier** and **OpenAI** out of the box, both using `1536`-dimensional vectors).

---

## Features

- **JWT Authentication**: Register/login with `bcrypt` password hashing, 7-day JWT tokens, and protected React routes.
- **PDF Ingestion Pipeline**: Upload PDFs (up to 10 MB) → per-page text extraction (`pdf-parse`) → ~500-token chunking with 50-token overlap at paragraph/sentence boundaries → batched embeddings (`max 50 chunks/call`) → MongoDB Atlas storage.
- **Atlas Vector Search Retrieval**: `$vectorSearch` pre-filtered strictly by `owner` (and optionally `docIds`), dropping chunks below a configurable similarity threshold (`0.5` default).
- **Real-Time SSE Streaming**: Streams `sources` → `token` → `done` events via `fetch` + `ReadableStream`, short-circuiting with `"I couldn't find this in your documents."` when no relevant context is found.
- **Security Hardening**: `helmet`, strict `CLIENT_URL` CORS allowlist, tiered `express-rate-limit` rules, centralized error handling, and zero logging of API keys or full document text.
- **Evaluation Harness**: Built-in `npm run eval` script measuring `Retrieval Hit@k` and `Answer Accuracy`.

---

## Architecture

```mermaid
flowchart LR
    U[React 18 + Vite Client] -->|JWT Auth & PDF Upload| API[Express API Server]
    U -->|POST /api/chat/ask SSE| API

    subgraph Ingestion Pipeline
        API --> P[parser.service.js\nPer-page pdf-parse]
        P --> C[chunker.service.js\n500-tok / 50-tok overlap]
        C --> E["embedding.service.js (1536 dims)"]
        E --> DB[(MongoDB Atlas\nDocument & Chunk)]
    end

    subgraph RAG Query Pipeline
        API --> QE[Embed Question]
        QE --> R[retriever.service.js\n$vectorSearch + owner filter]
        R --> DB
        R --> RAG[rag.service.js\nBuild Prompt & Stream]
        RAG --> LLM["Gemini 2.5 Flash / GPT-4o-mini"]
    end
```

---

## Project Structure

```text
documind-rag/
├── README.md
├── .gitignore
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── eval/
│   │   ├── questions.json
│   │   └── run-eval.js
│   └── src/
│       ├── index.js
│       ├── config/
│       │   ├── db.js
│       │   └── llm.js
│       ├── models/
│       │   ├── User.js
│       │   ├── Document.js
│       │   └── Chunk.js
│       ├── routes/
│       │   ├── auth.routes.js
│       │   ├── document.routes.js
│       │   └── chat.routes.js
│       ├── controllers/
│       │   ├── auth.controller.js
│       │   ├── document.controller.js
│       │   └── chat.controller.js
│       ├── services/
│       │   ├── parser.service.js
│       │   ├── chunker.service.js
│       │   ├── embedding.service.js
│       │   ├── retriever.service.js
│       │   └── rag.service.js
│       ├── middleware/
│       │   ├── auth.js
│       │   ├── upload.js
│       │   ├── rateLimit.js
│       │   └── errorHandler.js
│       └── utils/
│           └── prompts.js
└── client/
    ├── package.json
    ├── .env.example
    ├── vercel.json
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── api/client.js
        ├── context/AuthContext.jsx
        ├── hooks/useStreamChat.js
        ├── pages/
        │   ├── Login.jsx
        │   ├── Register.jsx
        │   └── Dashboard.jsx
        └── components/
            ├── UploadBox.jsx
            ├── DocumentList.jsx
            ├── ChatWindow.jsx
            ├── MessageBubble.jsx
            ├── SourceCard.jsx
            └── ProtectedRoute.jsx
```

---

## MongoDB Atlas Vector Search Index

Create a Vector Search index named **`chunk_vector_index`** on the **`chunks`** collection in MongoDB Atlas (`1536` dimensions — matches both `gemini-embedding-001` with `dimensions=1536` and OpenAI `text-embedding-3-small`):

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 1536,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "owner"
    },
    {
      "type": "filter",
      "path": "docId"
    }
  ]
}
```

---

## Environment Variables

### Server (`server/.env`)

| Variable | Description | Example |
| --- | --- | --- |
| `PORT` | Express server port | `5000` |
| `MONGO_URI` | MongoDB Atlas connection string | `mongodb+srv://user:pass@cluster.mongodb.net/documind` |
| `LLM_API_KEY` | Google Gemini API key (`AIza...`, free at Google AI Studio) or OpenAI key (`sk-...`) | `AIzaSy...` |
| `LLM_PROVIDER` *(optional)* | `gemini` or `openai` (auto-detected from `LLM_API_KEY` if omitted) | `gemini` |
| `JWT_SECRET` | Secret used to sign 7-day JWTs | `long-random-secret` |
| `CLIENT_URL` | Allowed frontend origin(s), comma-separated | `http://localhost:5173` |
| `MIN_SIMILARITY_SCORE` *(optional)* | Minimum vector similarity threshold (`0.5` default) | `0.5` |

### Client (`client/.env`)

| Variable | Description | Example |
| --- | --- | --- |
| `VITE_API_URL` | Base URL of the backend API | `http://localhost:5000` |

---

## Local Setup

### 1. Backend

```bash
cd server
cp .env.example .env
# Fill in MONGO_URI, LLM_API_KEY, JWT_SECRET, CLIENT_URL
npm install
npm run dev
```

### 2. Frontend

```bash
cd client
cp .env.example .env
# Confirm VITE_API_URL=http://localhost:5000
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Running the Evaluation Script

1. Upload one or more PDFs through the app (wait until status is `ready`).
2. Edit `server/eval/questions.json` so each item's `docFileName`, `question`, and `expectedAnswerContains` match your uploaded PDFs.
3. Run the evaluation from `server/`:

```bash
cd server
npm run eval
```

Optional environment variables:
- `EVAL_USER_EMAIL`: Restrict document lookup to a specific user account.
- `EVAL_TOP_K`: Override retrieval `topK` (default `5`).

The script outputs a per-question table plus **Retrieval Hit Rate@k** and **Answer Accuracy** percentages.

---

## Deployment Notes

### Backend on Render (Web Service)
1. Create a new **Web Service** pointing to your repository with **Root Directory** set to `server`.
2. **Build Command**: `npm install`
3. **Start Command**: `npm start`
4. Add environment variables (`MONGO_URI`, `LLM_API_KEY`, `JWT_SECRET`, `CLIENT_URL` set to your Vercel URL, `NODE_ENV=production`).
5. Ensure MongoDB Atlas **Network Access** allows connections from Render outbound IPs (or `0.0.0.0/0` if using dynamic IPs).

### Frontend on Vercel
1. Import the repository into Vercel with **Root Directory** set to `client`.
2. Framework Preset: **Vite** (`npm run build`, output directory `dist`).
3. Add environment variable `VITE_API_URL` pointing to your deployed Render URL (e.g. `https://documind-api.onrender.com`).
4. `client/vercel.json` is included so React Router routes (`/login`, `/register`) rewrite cleanly to `/index.html`.
5. Update `CLIENT_URL` on Render to match your live Vercel domain (e.g. `https://documind.vercel.app`) and redeploy.

# Veloce AI

Veloce AI is a full-stack agentic AI workspace that lets users create custom AI agents, chat with persistent conversation memory, analyze uploaded images, and automate actions across **Gmail**, **Google Calendar**, and **Instagram** using **LangGraph** human-in-the-loop approval workflows and a **Model Context Protocol (MCP)** tool server.

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [MCP Server & Tools](#mcp-server--tools)
- [API Endpoints](#api-endpoints)
- [Data Models](#data-models)
- [Credits & Pricing](#credits--pricing)
- [Prerequisites](#prerequisites)
- [Environment Variables](#environment-variables)
- [Local Setup & Running](#local-setup--running)
- [Implementation Notes](#implementation-notes)

---

## Key Features

- **Firebase Google Authentication & Session Cookies**: Sign in with Google via Firebase Auth on the frontend; the backend verifies the Firebase ID token with `firebase-admin`, upserts the user in MongoDB, and issues a 7-day `HttpOnly` JWT cookie.
- **Custom AI Agents**: Create, list, search, update, and delete custom agents with personalized system instructions, Groq model selection (`openai/gpt-oss-120b` or `openai/gpt-oss-20b`), temperature, and capability metadata.
- **Dual LangGraph Execution Modes**:
  - **Standard Chat (`/api/chat`)**: Lightweight conversational graph backed by MongoDB checkpointing when no agent is selected.
  - **Tool-Enabled Agent Chat (`/api/agent-chat`)**: ReAct-style LangGraph workflow integrating MCP tools with human-in-the-loop `interrupt()` approval gates.
- **Human-in-the-Loop (HITL) Approval Cards**: Sensitive actions—sending emails, creating Google Calendar events, and publishing Instagram posts—pause graph execution and render an interactive approval card in the chat UI before resuming via `Command({ resume: { approved } })`.
- **Intent Guard for Instagram Publishing**: Automatically blocks unrequested `publish_instagram_image` tool calls unless the user's latest prompt expresses explicit publishing intent, and generates an AI caption beforehand for review on the approval card.
- **Image Upload & Vision Analysis**: Upload images directly from the chat composer to Cloudinary (`<= 10 MB`) and analyze them with Google Gemini Vision (`gemini-2.5-flash` by default) via the `analyze_image` MCP tool.
- **Encrypted OAuth Integrations**: Connect and disconnect Gmail, Google Calendar, and Instagram. OAuth access and refresh tokens are encrypted at rest with **AES-256-GCM**.
- **Credit System & Razorpay Billing**: New users receive `100` free credits. Credits are deducted per interaction and can be topped up via Razorpay Checkout (`Pro` and `Team` plans) with HMAC-SHA256 signature and capture verification.

---

## Architecture

```mermaid
flowchart LR
    UI["React + Vite Frontend\n(Firebase Auth, Redux, Razorpay)"] -->|HTTP + Cookies| API["Express 5 Backend\n(/api/*)"]
    API -->|Auth & Persistence| DB["MongoDB + Mongoose\n& LangGraph Checkpointer"]
    API -->|Runs Graphs| LG["LangGraph Service\n(Groq LLM + HITL Interrupts)"]
    LG -->|stdio via MCPAdapter\n+ Short-lived HS256 JWT| MCP["AutoMate MCP Server\n(backend/mcp/server.js)"]
    MCP -->|OAuth / REST| G["Google APIs\n(Gmail & Calendar)"]
    MCP -->|Graph API| IG["Instagram Graph API"]
    MCP -->|Vision| GEM["Google Gemini Vision"]
    UI -->|Direct Unsigned Upload| CLD["Cloudinary"]
    API -->|Orders & Verify| RZP["Razorpay"]
```

### Agent Graph Flow (`backend/services/agentGraph.service.js`)

1. **`chat` node**: Invokes Groq (`openai/gpt-oss-120b` or `openai/gpt-oss-20b`) with bound `securedTools` and an `Asia/Kolkata`-aware system prompt. If an image URL and explicit Instagram publish intent are detected on the latest turn, `tool_choice` is forced to `publish_instagram_image`.
2. **`routeAfterChat`**:
   - No tool calls → `END`.
   - `publish_instagram_image` called without explicit publish intent → `blockInstagramPublish`.
   - Approval-protected tool (`send_email`, `create_calendar_event`, `publish_instagram_image`) → `actionApproval`.
   - Read-only / vision tools (`list_emails`, `read_email`, `list_calendar_events`, `analyze_image`, `get_current_time`) → `tools`.
3. **`actionApproval` node**: Enforces one approval-protected call at a time, generates an Instagram caption via Groq if missing, and pauses with LangGraph `interrupt(...)`. On resume:
   - Rejected / invalid → returns a `ToolMessage` failure and routes back to `chat`.
   - Approved → routes to `tools` (`ToolNode`), executes the MCP tool, and loops back to `chat`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router DOM 7, Redux Toolkit, Tailwind CSS v4, shadcn / `@base-ui/react`, Axios, Firebase Web SDK, Sonner, Lucide React, React Icons |
| **Backend** | Node.js (ESM), Express 5, Mongoose 9, MongoDB 7, Firebase Admin SDK, `jsonwebtoken`, `cookie-parser`, `cors`, `dotenv`, `zod` v4 |
| **AI & Agents** | `@langchain/langgraph`, `@langchain/langgraph-checkpoint-mongodb`, `@langchain/groq`, `@langchain/core`, `@langchain/mcp-adapters`, `@modelcontextprotocol/server`, `@google/genai` |
| **External Services** | Groq API, Google Gemini API, Google OAuth2 (Gmail & Calendar via `googleapis`), Meta / Instagram Graph API, Cloudinary, Razorpay |

---

## Project Structure

```text
.
├── .gitignore
├── main.py                              # Minimal uv/Python placeholder entrypoint
├── pyproject.toml                       # Root Python project metadata (no dependencies)
├── backend/
│   ├── index.js                         # Express app setup, CORS, routes, MongoDB startup
│   ├── package.json
│   ├── config/
│   │   ├── db.js                        # Mongoose connection (MONGODB_URI)
│   │   ├── firebase.js                  # Firebase Admin initialization (serviceAccountKey.json)
│   │   ├── googleOAuth.js               # Google OAuth2 client & Gmail/Calendar scopes
│   │   ├── langgraph-checkpointer.js    # MongoDBSaver singleton for LangGraph memory
│   │   └── razorpay.js                  # Razorpay SDK client initialization
│   ├── controllers/
│   │   ├── agent.controller.js          # Agent CRUD handlers
│   │   ├── agentChat.controller.js      # Agent chat & HITL approval resume handlers
│   │   ├── auth.controller.js           # Firebase login, JWT cookie, logout, /me
│   │   ├── chat.controller.js           # Standard non-agent chat handler
│   │   ├── integration.controller.js    # Google & Instagram OAuth connect/callback/status/disconnect
│   │   └── payment.controller.js        # Razorpay order creation & HMAC verification
│   ├── mcp/
│   │   ├── server.js                    # Stdio MCP server exposing 8 tools
│   │   ├── langgraph-mcp.js             # MCPAdapter bridge spawning server.js over stdio
│   │   ├── client.js                    # Standalone MCP stdio test client
│   │   ├── testMcp.js                   # Standalone MCP filesystem test script
│   │   └── tools/calculator.js          # Arithmetic utility functions
│   ├── middleware/
│   │   └── protect.js                   # JWT cookie verification middleware
│   ├── models/
│   │   ├── agent.model.js
│   │   ├── integration.model.js
│   │   ├── payment.model.js
│   │   └── user.model.js
│   ├── routes/
│   │   ├── agent.routes.js
│   │   ├── agentChat.routes.js
│   │   ├── auth.routes.js
│   │   ├── chat.routes.js
│   │   ├── integration.route.js
│   │   └── payment.routes.js
│   ├── services/
│   │   ├── agentGraph.service.js        # Tool-calling LangGraph with HITL & MCP wrappers
│   │   └── chatGraph.service.js         # Basic conversational LangGraph
│   └── utils/
│       ├── deductCredits.js             # Atomic MongoDB credit deduction helper
│       └── encrypt.js                   # AES-256-GCM encrypt/decrypt helpers
└── frontend/
│   ├── public/favicon.svg               # Veloce AI SVG favicon
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js                   # Vite + React + Tailwind v4 + "@" alias
│   └── src/
│       ├── App.jsx                      # Client routes & auth gating
│       ├── api.js                       # Axios instance (withCredentials: true)
│       ├── firebase.js                  # Firebase client initialization & GoogleAuthProvider
│       ├── main.jsx                     # Redux Provider & app mount
│       ├── lib/
│       │   ├── theme.js                 # Shared midnight indigo-violet gradient styles
│       │   └── utils.js
│       ├── components/
│       │   ├── VeloceLogo.jsx           # Custom geometric Veloce AI SVG logo
│       │   ├── login-form.jsx           # Google popup login card
│       │   └── ui/                      # Reusable UI primitives
        ├── features/
        │   ├── auth.js                  # Auth API calls
        │   ├── chat.js                  # Chat, agent chat & approval API calls
        │   └── agents/agentApi.js       # Agent CRUD API calls
        ├── hooks/useFetchMe.jsx         # Hydrates authenticated user on load
        ├── redux/
        │   ├── store.js
        │   └── userSlice.js
        └── pages/
            ├── Home.jsx                 # Chat workspace, agent selector, Cloudinary upload, approval cards
            ├── Login.jsx                # Login page
            ├── Agents.jsx               # Agent management grid
            ├── CreateAgent.jsx          # Agent creation form
            ├── Integration.jsx          # Gmail, Google Calendar & Instagram connection settings
            └── Pricing.jsx              # Credit plans & Razorpay checkout
```

---

## MCP Server & Tools

`backend/mcp/server.js` runs as an MCP server (`automate-mcp-server` v1.0.0) over `StdioServerTransport` and is loaded by `backend/mcp/langgraph-mcp.js`. Protected tools require a 2-minute HS256 JWT (`AUTOMATE_MCP_SECRET`, issuer `automate-backend`, audience `automate-mcp`) minted per tool invocation in `agentGraph.service.js`.

| Tool Name | Approval Required | Description |
| --- | --- | --- |
| `get_current_time` | No | Returns the current UTC timestamp in ISO 8601 format. |
| `list_emails` | No | Searches/lists Gmail messages (`query`, `maxResults` up to 25). |
| `read_email` | No | Reads full Gmail message headers and decoded text/HTML body by `messageId`. |
| `send_email` | **Yes** | Sends a UTF-8 email via Gmail (`to`, `subject`, `body`). |
| `list_calendar_events` | No | Lists primary Google Calendar events within an ISO 8601 `timeMin`–`timeMax` window. |
| `create_calendar_event` | **Yes** | Creates a primary Google Calendar event (`summary`, `description`, `startDateTime`, `endDateTime`, `timeZone`). |
| `publish_instagram_image` | **Yes** | Generates a caption (via Groq if omitted), creates a container on Instagram Graph API, polls status, and publishes an HTTPS image URL. |
| `analyze_image` | No | Fetches a public HTTPS image (blocks local/internal hosts, max 10 MB, JPEG/PNG/WEBP/GIF) and analyzes it using Google Gemini Vision. |

---

## API Endpoints

All protected endpoints require the `token` `HttpOnly` cookie set by `/api/auth/login`.

### Authentication (`/api/auth`)
- `POST /api/auth/login` — Verify Firebase ID token in `{ token }`, upsert user, set JWT cookie.
- `POST /api/auth/logout` — Clear the `token` cookie.
- `GET /api/auth/me` *(protected)* — Return current user profile and `credits`.

### Agents (`/api/agents`, all protected)
- `POST /api/agents` — Create a new agent (`name`, `description`, `instructions`, `model`, `temperature`, `tools`).
- `GET /api/agents` — List all agents for the authenticated user.
- `GET /api/agents/:id` — Fetch a single agent by ID.
- `PUT /api/agents/:id` — Update allowed agent fields (`name`, `description`, `instructions`, `model`, `temperature`, `tools`, `knowledgeBases`, `isActive`).
- `DELETE /api/agents/:id` — Delete an agent.

### Chat (`/api/chat` & `/api/agent-chat`, all protected)
- `POST /api/chat` — Standard chat without custom agent tools (`{ message, threadId? }`). Deducts **5 credits**.
- `POST /api/agent-chat` — Chat with an active agent (`{ agentId, message, threadId? }`). Returns `200` with `reply` (deducts **10 credits**) or `202` with `requiresApproval: true` and `interrupts`.
- `POST /api/agent-chat/approve-email` — Resume a paused LangGraph interrupt for email, calendar, or Instagram approval (`{ agentId, threadId, approved }`). Deducts **15 credits** upon final completion.

### Integrations (`/api/integrations`)
- `GET /api/integrations` *(protected)* — Get connection status for `gmail`, `googleCalendar`, and `instagram`.
- `GET /api/integrations/google/connect` *(protected)* — Generate Google OAuth consent URL.
- `GET /api/integrations/google/callback` — Handle Google OAuth callback, encrypt tokens, redirect to `FRONTEND_URL`.
- `POST /api/integrations/google/disconnect` *(protected)* — Remove Google integration.
- `GET /api/integrations/instagram/auth` *(protected)* — Generate Meta/Facebook OAuth dialog URL.
- `GET /api/integrations/instagram/callback` — Verify OAuth state & Instagram account, encrypt token, redirect to `FRONTEND_URL`.
- `GET /api/integrations/instagram/status` *(protected)* — Get Instagram connection status.
- `POST /api/integrations/instagram/disconnect` *(protected)* — Remove Instagram integration.

### Payments (`/api/payment`, all protected)
- `POST /api/payment/create` — Create a Razorpay order for `{ plan: "pro" | "team" }`.
- `POST /api/payment/verify` — Verify Razorpay signature and capture status, then credit user account.

---

## Data Models

- **User** (`backend/models/user.model.js`): `firebaseUid` (unique), `name`, `email` (unique), `profilePicture`, `credits` (default `100`, min `0`).
- **Agent** (`backend/models/agent.model.js`): `userId`, `name`, `description`, `instructions`, `provider` (`"groq"`), `model` (default `"openai/gpt-oss-120b"`), `temperature` (default `0.7`), `tools` (`[String]`), `knowledgeBases`, `isActive`.
- **IntegrationConnection** (`backend/models/integration.model.js`): `userId`, `provider` (`"google"` | `"instagram"`), `services` (`"gmail"`, `"google_calendar"`, `"instagram"`), `providerAccountId`, `account` (`email`, `username`, `displayName`), encrypted `tokens` (`accessToken`, `refreshToken`, `expiresAt`), `scopes`, `status`.
- **Payment** (`backend/models/payment.model.js`): `userId`, `plan` (`"pro"` | `"team"`), `credits`, `amount` (paise), `currency` (`"INR"`), `razorpayOrderId`, `razorpayPaymentId`, `status` (`"created"` | `"paid"` | `"failed"`).

---

## Credits & Pricing

| Plan | Price | Credits | Notes |
| --- | --- | --- | --- |
| **Starter** | Free | 100 | Default starting balance for new users |
| **Pro** | ₹299 (`29900` paise) | 500 | One-time Razorpay checkout |
| **Team** | ₹799 (`79900` paise) | 2,000 | One-time Razorpay checkout |

**Credit usage**:
- Standard chat (`POST /api/chat`): **5 credits**
- Agent chat (`POST /api/agent-chat`): **10 credits**
- Resumed approval workflow (`POST /api/agent-chat/approve-email`): **15 credits**

---

## Prerequisites

- **Node.js** (v20+ recommended; ESM + JSON import attributes `with { type: "json" }` are used in `backend/config/firebase.js`)
- **MongoDB** instance (Atlas or local)
- **Firebase Project** with Google Sign-In enabled + a downloaded service account JSON file placed at `backend/serviceAccountKey.json`
- **Groq API Key**
- **Google Gemini API Key** (for `analyze_image`)
- **Google Cloud OAuth 2.0 Credentials** (Gmail & Google Calendar APIs enabled)
- **Meta / Instagram App & Graph API Credentials** (for Instagram integration)
- **Cloudinary Account** with an unsigned upload preset (for chat image uploads)
- **Razorpay Account** (Test or Live API keys)

---

## Environment Variables

### Backend (`backend/.env`)

```env
# Server & CORS
PORT=5000
CLIENT_URL=http://localhost:5173
FRONTEND_URL=http://localhost:5173

# Database
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>

# Auth & Cryptography
JWT_SECRET=your_jwt_secret
AUTOMATE_MCP_SECRET=your_mcp_hs256_secret
ENCRYPTION_KEY=64_hex_characters_for_aes_256_gcm

# AI Providers
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
GOOGLE_API_KEY=your_google_gemini_api_key
GEMINI_VISION_MODEL=gemini-2.5-flash

# Google OAuth (Gmail & Calendar)
GOOGLE_CLIENT_ID=your_google_oauth_client_id
GOOGLE_CLIENT_SECRET=your_google_oauth_client_secret
GOOGLE_REDIRECT_URI=http://localhost:5000/api/integrations/google/callback

# Instagram / Meta OAuth & Graph API
INSTAGRAM_APP_ID=your_meta_app_id
INSTAGRAM_APP_SECRET=your_meta_app_secret
INSTAGRAM_CONFIG_ID=your_facebook_login_config_id
INSTAGRAM_REDIRECT_URI=http://localhost:5000/api/integrations/instagram/callback
INSTAGRAM_ACCOUNT_ID=your_instagram_business_account_id
INSTAGRAM_ACCESS_TOKEN=your_instagram_graph_access_token
INSTAGRAM_GRAPH_VERSION=v23.0

# Razorpay
RAZORPAY_KEY_ID=your_razorpay_key_id
RAZORPAY_KEY_SECRET=your_razorpay_key_secret
```

### Frontend (`frontend/.env`)

```env
VITE_SERVER_URL=http://localhost:5000
VITE_FIREBASE_API_KEY=your_firebase_web_api_key
VITE_CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
VITE_CLOUDINARY_UPLOAD_PRESET=your_unsigned_upload_preset
```

---

## Local Setup & Running

1. **Install dependencies**

   ```bash
   # Backend
   cd backend
   npm install

   # Frontend
   cd ../frontend
   npm install
   ```

2. **Add Firebase Admin credentials**

   Place your Firebase service account JSON at `backend/serviceAccountKey.json` (ignored by `.gitignore`). Also verify `frontend/src/firebase.js` matches your Firebase web project configuration.

3. **Configure environment files**

   Create `backend/.env` and `frontend/.env` using the variables listed above. Ensure `PORT` in `backend/.env` matches `VITE_SERVER_URL` in `frontend/.env` and `CLIENT_URL` / `FRONTEND_URL` match the Vite dev server URL (`http://localhost:5173`).

4. **Start the backend and frontend**

   ```bash
   # Terminal 1 - Backend (nodemon)
   cd backend
   npm run dev

   # Terminal 2 - Frontend (Vite)
   cd frontend
   npm run dev
   ```

5. **Optional: Test the MCP server standalone**

   ```bash
   cd backend
   node mcp/client.js
   ```

---

## Implementation Notes

- **Port configuration**: `backend/index.js` falls back to port `5000`, whereas `frontend/src/api.js` falls back to `http://localhost:8000` if `VITE_SERVER_URL` is unset. Always set `VITE_SERVER_URL` explicitly to match `PORT`.
- **Tool binding scope**: While `CreateAgent.jsx` stores selected tool IDs on `Agent.tools`, `agentGraph.service.js` currently binds all wrapped MCP tools (`securedTools`) to the agent LLM at runtime.
- **Instagram OAuth callback**: `integration.controller.js` verifies the Meta OAuth `code`/`state` callback and validates `INSTAGRAM_ACCOUNT_ID` and `INSTAGRAM_ACCESS_TOKEN` from environment variables against the Graph API.
- **Root Python files**: `main.py` and `pyproject.toml` at the repository root are unused placeholder files; the application runs entirely on Node.js (`backend/`) and React/Vite (`frontend/`).

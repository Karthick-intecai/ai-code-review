# DiffGuard — AI Code Review Dashboard

DiffGuard connects to your GitHub repositories, runs background AI pull request reviews powered by **xAI Grok** (behind a swappable `LlmProvider` interface), and lets you **approve, edit, or reject** every AI comment before anything is posted to GitHub.

## Stack
- **Frontend**: Next.js (App Router) + TypeScript + `@fruit-labs/design`
- **Backend**: NestJS + TypeScript + `@nestjs/mongoose` + BullMQ (`@nestjs/bullmq`)
- **Database & Queue**: MongoDB + Redis
- **API Docs**: Scalar (`/api/docs`) via `@scalar/nestjs-api-reference` + `@nestjs/swagger`

---

## Prerequisites
- Node.js 20+ and npm
- **MongoDB** (local or Docker)
- **Redis** (local via Homebrew or Docker — required by BullMQ)
- A **GitHub OAuth App**
- An **xAI Grok API key** (`GROK_API_KEY`)

---

## Setup Steps

### 1. Install Dependencies
```bash
npm install
```

### 2. Start MongoDB and Redis
Using Docker Compose (starts both MongoDB on `:27017` and Redis on `:6379`):
```bash
docker compose up -d
```

Or if you already run MongoDB locally (e.g. via MongoDB Compass) and only need Redis:
```bash
# Option A: Homebrew
brew services start redis

# Option B: Docker (Redis only)
docker compose up -d redis
```

Verify Redis is running:
```bash
redis-cli ping
# Expected output: PONG
```

### 3. Configure Environment Variables
Create `apps/api/.env` from the example:
```bash
cp apps/api/.env.example apps/api/.env
```

Fill in the required values in `apps/api/.env`:
- `MONGODB_URI`: `mongodb://localhost:27017/diffguard`
- `REDIS_HOST` / `REDIS_PORT`: `localhost` / `6379`
- `JWT_SECRET`: random string (at least 16 characters)
- `TOKEN_ENCRYPTION_KEY`: 64-character hex string (32 bytes), e.g. `openssl rand -hex 32`
- `GITHUB_CLIENT_ID` & `GITHUB_CLIENT_SECRET`: from GitHub Developer Settings → OAuth Apps (set **Authorization callback URL** to `http://localhost:4000/api/auth/github/callback`)
- `GROK_API_KEY`: your xAI Grok API key

Optionally configure `apps/web/.env.local` if your API runs on a non-default URL:
```bash
cp apps/web/.env.example apps/web/.env.local
```

### 4. Run the Applications
Start the NestJS API (`:4000`) and Next.js frontend (`:3000`):
```bash
npm run dev:api
npm run dev:web
```

- **Web App**: http://localhost:3000/login
- **API Reference (Scalar)**: http://localhost:4000/api/docs

---

## Running Tests & Builds

```bash
# Unit tests (diff parser, token encryption, AI schema validator, comment posting)
npm run test:api

# End-to-end tests
npm run test:api:e2e

# Production builds
npm run build:api
npm run build:web
```

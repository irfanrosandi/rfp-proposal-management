# RFP Proposal Management Backend

A standalone NestJS backend API for the RFP Tool Proposal Management feature. Provides REST endpoints for creating proposals, uploading context documents, integrating with the Gemini API for RFP assessment, enforcing a time-limited Q&A workflow, generating proposal PDFs, and handling quote requests.

## Tech Stack

- **Runtime**: Node.js 20+
- **Framework**: NestJS 10+
- **Language**: TypeScript 5+
- **Database**: PostgreSQL 15+
- **ORM**: Prisma ORM 7
- **AI Integration**: Google Gemini API via `@google/generative-ai`
- **PDF Generation**: pdfkit
- **Testing**: Jest + Supertest

## Setup

### Docker (Recommended)

```bash
# Set your Gemini API key
export GEMINI_API_KEY=your-api-key-here

# Start all services
docker compose up --build
```

The API will be available at `http://localhost:3001` and Swagger UI at `http://localhost:3001/api/docs`.

### Local Development

1. **Prerequisites**: Node.js 20+, PostgreSQL 15+

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment**:
   ```bash
   cp .env.example .env
   # Edit .env with your database URL and Gemini API key
   ```

4. **Set up database**:
   ```bash
   npx prisma migrate dev
   ```

5. **Start the server**:
   ```bash
   npm run start:dev
   ```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/proposals` | List all proposals (sorted by updatedAt desc) |
| POST | `/proposals` | Create a new proposal |
| POST | `/proposals/:id/documents` | Upload documents (max 10, max 5MB, .pdf/.doc/.txt) |
| POST | `/proposals/:id/assess` | Assess proposal with RFP summary |
| POST | `/proposals/:id/answer` | Submit answers to clarifying questions |
| POST | `/proposals/:id/quote` | Request a quote for completed proposal |

### Swagger Documentation

Visit `http://localhost:3001/api/docs` for interactive API documentation with request/response schemas.

## Proposal Status Flow

```
DRAFT -> ASSESSED -> COMPLETED -> QUOTE_REQUESTED
```

- **DRAFT**: Initial state after creation
- **ASSESSED**: After submitting RFP summary and Gemini assessment
- **COMPLETED**: After answering clarifying questions (PDF generated)
- **QUOTE_REQUESTED**: After requesting a formal quote

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3001` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:3000` |
| `APP_URL` | Base URL for generated PDF links | `http://localhost:3001` |
| `DATABASE_URL` | PostgreSQL connection string | — |
| `GEMINI_API_KEY` | Google Gemini API key | — (required) |
| `GEMINI_MODEL` | Gemini model name | `gemini-2.5-pro` |
| `GEMINI_TIMEOUT_MS` | Gemini request timeout in ms | `30000` |
| `UPLOAD_PATH` | Document upload directory | `./uploads/documents` |
| `PDF_STORAGE_PATH` | Generated PDF directory | `./uploads/pdfs` |
| `CONTEXT_TIMER_MINUTES` | Q&A timer duration in minutes | `15` |

## Running Tests

```bash
# Unit tests
npm test

# E2E tests (requires running PostgreSQL)
npm run test:e2e

# Test coverage
npm run test:cov
```

## Project Structure

```
src/
├── common/           # Shared filters, validators, constants
├── documents/        # Document upload module
├── gemini/           # Gemini AI integration module
├── pdf/              # PDF generation module
├── prisma/           # Database module (Prisma ORM)
├── proposals/        # Main proposals module (all 6 endpoints)
├── app.module.ts     # Root module
└── main.ts           # Application entry point
```

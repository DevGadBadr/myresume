# Web app (Next.js UI)

The Next.js editor lives at the repo root (`src/`) for a single deploy on port 3007.
It imports `@resume/core` for document building and calls `@resume/api` PDF helpers via `src/app/api/*`.

Logical split:
- UI / editor → this web surface
- HTTP API → `src/app/api` + `apps/api` helpers
- Domain → `packages/core`
- PDF → `packages/pdf`

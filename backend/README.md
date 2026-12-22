# Backend (T3 monolith)

This project uses the **T3** architecture pattern: the application backend and tRPC API live inside the Next.js app at [`../frontend/`](../frontend/), not in a separate service.

- **tRPC routers:** `frontend/src/server/api/routers/`
- **Prisma / database:** `frontend/prisma/`
- **HTTP:** same-origin `/api/trpc` and `/api/auth`

Docker Compose runs a single **`frontend`** container (port 3000) plus **`db`** (PostgreSQL).
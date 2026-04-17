## University Attendance Management System (UAMS)

Production-grade but visually simple attendance system with **Admin / Teacher / Student** roles, **JWT auth + refresh token rotation**, strict **RBAC + ownership checks**, **Excel roster import**, normalized Postgres schema, and **real-time teacher live count** via Socket.IO.

### Architecture summary

- **Frontend**: React + TypeScript + Vite SPA
  - Simple white/black UI with primary accent `#204f0f`
  - Role-scoped navigation (Teacher/Student/Admin)
- **Backend**: Node.js + TypeScript + Express
  - `/api/v1/...` versioned REST API
  - Zod request validation at boundaries
  - JWT access tokens + refresh token rotation (refresh stored in httpOnly cookie)
  - Double-submit CSRF protection for refresh/logout endpoints
  - Audit logging to Postgres
  - Socket.IO for real-time live attendance updates
- **DB**: PostgreSQL + Prisma (parameterized queries)
  - Normalized schema (**no dynamic date columns**)

### Final directory tree

```
devops/
  backend/
    .env.example
    eslint.config.js
    package.json
    prisma/
      migrations/
        0001_init/
          migration.sql
        migration_lock.toml
      schema.prisma
      seed.ts
    src/
      app.ts
      audit.ts
      auth/
        jwt.ts
        password.ts
      env.ts
      errors.ts
      logger.ts
      middleware/
        auth.ts
        errorHandler.ts
        security.ts
        validate.ts
      prisma.ts
      rateLimits.ts
      routes/
        admin.ts
        auth.ts
        student.ts
        teacher.ts
      server.ts
      sockets.ts
    test/
      auth.integration.test.ts
      excel.integration.test.ts
      helpers.ts
      security.integration.test.ts
      session.integration.test.ts
    tsconfig.json
    vitest.config.ts
  frontend/
    .env.example
    eslint.config.js
    index.html
    package.json
    src/
      main.tsx
      styles.css
      vite-env.d.ts
      ui/
        App.tsx
        components/
          NavBar.tsx
        pages/
          LoginPage.tsx
          admin/
            AdminAuditPage.tsx
            AdminUsersPage.tsx
          student/
            StudentDashboardPage.tsx
          teacher/
            TeacherBatchesPage.tsx
            TeacherLiveMonitorPage.tsx
            TeacherRosterUploadPage.tsx
            TeacherSessionControlPage.tsx
        state/
          auth.tsx
        utils/
          api.ts
    tsconfig.json
    vite.config.ts
  samples/
    roster-template.csv
  .env.example
  .gitignore
  docker-compose.yml
  design-spec.txt
  package.json
  prd.txt
```

### Database migration SQL

- **Initial migration**: `backend/prisma/migrations/0001_init/migration.sql`

### Setup (local)

#### Prereqs

- Node.js 20+
- Docker Desktop (for local Postgres)

#### 1) Start Postgres

```bash
docker compose up -d
```

#### 2) Install dependencies

```bash
npm install
```

#### 3) Configure environment variables

```bash
copy backend\\.env.example backend\\.env
copy frontend\\.env.example frontend\\.env
```

Edit `backend/.env` and set long secrets:

- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`

#### 4) Run migrations + seed

```bash
npm run -w backend prisma:deploy
npm run -w backend seed
```

#### 5) Run dev servers

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend: `http://localhost:4000/healthz`

### Seed accounts

- **Admin**: `admin / Admin@12345`
- **Teacher**: `teacher1 / Teacher@12345`
- **Student**: `S1001 / Student@12345`

### Key API endpoints (minimum required)

- **Auth**
  - `POST /api/v1/auth/login`
  - `POST /api/v1/auth/refresh` (requires `x-csrf-token` header)
  - `POST /api/v1/auth/logout` (requires `x-csrf-token` header)
- **Teacher**
  - `POST /api/v1/teacher/batches`
  - `POST /api/v1/teacher/batches/:batchId/students/import-excel`
  - `POST /api/v1/teacher/sessions`
  - `POST /api/v1/teacher/sessions/:sessionId/start`
  - `POST /api/v1/teacher/sessions/:sessionId/stop`
  - `GET  /api/v1/teacher/sessions/:sessionId/live`
  - `PATCH /api/v1/teacher/sessions/:sessionId/attendance/:studentId`
- **Student**
  - `POST /api/v1/student/sessions/:sessionId/mark`
  - `GET  /api/v1/student/attendance/me`
- **Admin**
  - `POST /api/v1/admin/users`
  - `PATCH /api/v1/admin/users/:userId/role`
  - `GET  /api/v1/admin/audit/logs`

### Excel import

- Upload endpoint: `POST /api/v1/teacher/batches/:batchId/students/import-excel`
- Required headers:
  - `name`
  - `enrollment_number`
- Sample template: `samples/roster-template.csv` (open/save as `.xlsx` in Excel if needed)

### Tests

```bash
npm run -w backend test
```

Expected outcomes:

- Auth tests pass (login + refresh rotation + CSRF requirement).
- Excel import test passes (valid rows inserted, invalid rows reported).
- Session lifecycle test passes (ACTIVE-only marks, idempotent one-student-one-mark).
- SQLi negative test passes (payload does not bypass login).

### Threat model notes (short)

- **SQLi**: Prisma parameterized queries only; no string concatenation.
- **XSS**: Minimal UI; backend returns JSON only; frontend uses React escaping; CSP headers on backend.
- **CSRF**: Refresh/logout use httpOnly cookies + **double-submit CSRF token** header check.
- **IDOR**: Teacher and student routes enforce ownership + batch/session membership checks.
- **Brute force**: `/auth/login` rate limited; generic error response.
- **Abuse/DDoS**: Global rate limit + tighter endpoint limits; recommend WAF/CDN in prod.
- **Auditability**: DB audit logs for auth attempts, role changes, session/attendance events.

### Known limitations / trade-offs (explicit)

- **Imported roster students don’t automatically get login accounts** in Phase 1. This is intentional: returning “temporary passwords” to a teacher is insecure. Instead, Admin creates Student users and links them to `students.user_id` (future: self-registration with enrollment verification).
- **Redis is not included** (kept minimal). For high-scale deployments, move rate-limits and refresh-token revocation tracking to Redis.


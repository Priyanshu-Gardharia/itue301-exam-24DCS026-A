# MediSlot Clinic Appointment Booking System

MediSlot is a full-stack clinic appointment booking system built with React, Vite, Express.js, and MongoDB/Mongoose. It supports role-based patient, doctor, and admin workflows, server-side fee calculation, client-side appointment filtering, lazy-loaded doctor tools, in-memory caching, and non-blocking event-driven appointment reminders.

---

## Technologies Used

- **Frontend (`/frontend`):** React 19, Vite 8, React Router DOM 7, Oxlint
- **Backend (`/backend`):** Node.js, Express 4, MongoDB & Mongoose 8, `bcryptjs`, `jsonwebtoken`, `node-cache`, Node `EventEmitter`, `cors`, `dotenv`
- **Testing:** Node built-in test runner (`node --test`) against MongoDB

---

## Repository Structure

```text
.
├── frontend/              # React + Vite frontend application
│   ├── public/
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── backend/               # Express + Mongoose REST API
│   ├── config/
│   ├── controllers/
│   ├── events/
│   ├── listeners/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── tests/
│   ├── utils/
│   ├── .env.example
│   ├── app.js
│   ├── package.json
│   └── server.js
├── .env.example           # Frontend environment template (VITE_API_URL)
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** v20+ and **npm**
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or a valid MongoDB connection URI)

---

## Frontend Setup & Run (`/frontend`)

1. Configure environment variables (optional locally — defaults to `http://localhost:5000/api/v1`):
   Copy root `.env.example` to `.env` (or `frontend/.env`), keeping secrets out of Git:
   ```env
   VITE_API_URL=http://localhost:5000/api/v1
   ```
2. Install dependencies, lint, build, and run from `/frontend`:
   ```powershell
   cd frontend
   npm install
   npm run lint
   npm run build
   npm run dev
   ```

---

## Backend Setup, Seed & Run (`/backend`)

1. Create `backend/.env` from `backend/.env.example` (never commit `backend/.env`):
   ```env
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/medislot
   JWT_SECRET=replace_with_a_strong_random_secret
   ```
2. Install dependencies, seed sample data, run automated tests, and start the API server from `/backend`:
   ```powershell
   cd backend
   npm install
   npm run seed
   npm test
   npm start
   ```

---

## Authentication & Seeded Test Accounts

- Passwords are hashed with `bcryptjs` (`10` salt rounds), stored with `select: false`, and stripped in `User.toJSON`.
- `POST /api/v1/auth/login` explicitly selects `+password`, verifies the hash, and issues a **1-hour JWT** containing `{ id, role }` (and `doctorId` for doctor accounts).
- Each `doctor` account is linked 1:1 to its `Doctor` document via `User.doctorId` (required when `role === 'doctor'`, optional/`null` for `patient` and `admin`).
- Running `npm run seed` is idempotent and preserves existing patients, doctors, and appointments.

Default local test password (`SEED_PASSWORD || 'MediSlot@123'`): **`MediSlot@123`**

| Role | Email | Linked Doctor | Availability |
|---|---|---|---|
| `patient` | `patient@medislot.local` | — | — |
| `admin` | `admin@medislot.local` | — | — |
| `doctor` | `ananya@medislot.local` | Dr. Ananya Sharma (`General Medicine`, ₹500) | `true` |
| `doctor` | `neha@medislot.local` | Dr. Neha Kulkarni (`Pediatrics`, ₹650) | `true` |
| `doctor` | `vikram@medislot.local` | Dr. Vikram Patel (`Dermatology`, ₹700) | `true` |
| `doctor` | `rohan@medislot.local` | Dr. Rohan Mehta (`Orthopedics`, ₹800) | `false` |

---

## API Overview (`/api/v1`)

| Method | Endpoint | Access | Behavior |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Registers a `patient` (`name`, `email`, `password`, 10-digit `phone`), hashes password, returns `201` (`409` duplicate email). |
| `POST` | `/api/v1/auth/login` | Public | Verifies credentials with `bcryptjs`, returns 1-hour JWT and safe user info (`200`), or `401` on invalid credentials. |
| `GET` | `/api/v1/doctors` | Public | Returns available doctors (`name`, `specialization`, `consultationFee`, `isAvailable`) with 60s `node-cache` (`X-Cache: MISS/HIT`). |
| `PATCH` | `/api/v1/doctors/:id` | Protected (`admin`) | Updates permitted doctor fields (`consultationFee` `100`–`5000`, etc.) and invalidates `doctors:all` cache (`404` if missing). |
| `POST` | `/api/v1/appointments` | Protected (authenticated) | Validates `doctorId`, non-past `date` (UTC midnight), 8 morning slots (`09:00`–`12:30`), `visitType` (`in-person` \| `video`); rejects missing/unavailable doctor (`400`) & active slot conflicts (`409`); calculates fee server-side (`100%` / `Math.round(80%)`); emits `appointment-booked`; returns `201`. |
| `GET` | `/api/v1/appointments/my` | Protected (authenticated) | Returns only the logged-in patient's appointments sorted newest date first (`date: -1`), populating `doctorId` (`name`, `specialization`). |
| `GET` | `/api/v1/appointments/doctor` | Protected (`doctor`) | Returns only appointments matching the logged-in doctor's `doctorId` sorted chronologically, safely populating `patientId` (`name`, `email`, `phone`). |
| `PATCH` | `/api/v1/appointments/:id/cancel` | Protected (owner) | Cancels a patient's own `booked` appointment (`403` non-owner, `404` missing, `400` non-`booked`), releasing the slot for rebooking. |
| `PATCH` | `/api/v1/appointments/:id/status` | Protected (`doctor`, `admin`) | Enforces forward-only transitions (`booked` → `checked-in` → `in-consultation` → `completed`; `400` on backward/skipped transitions or cancel attempts). Doctors can update only their own appointments (`403` otherwise). |

### Middleware Pipeline & Validation Error Example

Middleware executes in `backend/app.js` in order: `requestLogger` → `cors()` & `express.json()` → `/api/v1/*` routes (`authGuard`, `authorize`, `validateAppointment`) → `notFoundHandler` (`404`) → centralized `errorHandler` (`ValidationError` `400`, `CastError` `400`, duplicate key `11000` `409`, JWT errors `401`, internal errors `500` without stack traces).

Example `HTTP 400` Mongoose `ValidationError` response (`POST /api/v1/auth/register` with `"phone": "12345"`):

```json
{
  "message": "Phone number must be exactly 10 digits.",
  "errors": [
    "Phone number must be exactly 10 digits."
  ]
}
```

---

## Richardson Maturity Model Assessment

- **Level 0 (POX / RPC):** Single URI tunnel for all actions.
- **Level 1 (Resources):** Distinct resource-oriented URIs (`/auth`, `/doctors`, `/appointments`).
- **Level 2 (HTTP Verbs & Status Codes):** Proper HTTP verbs (`GET`, `POST`, `PATCH`) with semantic status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`).
- **Level 3 (HATEOAS):** Responses embed hypermedia `_links` guiding client state transitions.

**MediSlot API Assessment:** **Level 2.** The API organizes endpoints around resource URIs (`/api/v1/auth`, `/api/v1/doctors`, `/api/v1/appointments`) and uses standard HTTP verbs and status codes, without embedding Level 3 hypermedia `_links` in responses.

---

## Production Bundle Measurements (`npm run build` from `/frontend`)

`DoctorPanel` is lazy-loaded in `frontend/src/App.jsx` via `React.lazy(() => import('./pages/DoctorPanel'))` and `Suspense` (`Loading doctor tools…`), emitting a separate chunk on production build.

| Asset / Build | Raw Size | Gzip Size | Notes |
|---|---|---|---|
| Baseline Main JS (before lazy loading) | `277.55 kB` | `86.92 kB` | Temporary static import baseline (`index-CqRpbOXq.js`) |
| Latest Main JS (with lazy loading) | `278.59 kB` | `87.51 kB` | `dist/assets/index-CRA0_aaT.js` |
| Lazy `DoctorPanel` JS Chunk | `5.48 kB` | `1.86 kB` | `dist/assets/DoctorPanel-D4QcQLG4.js` (loaded only on `/doctor`) |
| Production CSS | `11.03 kB` | `2.61 kB` | `dist/assets/index-CLU_vMkn.css` |

---

## Caching & Response-Time Evidence (`GET /api/v1/doctors`)

- **Cache Implementation (`backend/utils/cache.js` & `backend/controllers/doctorController.js`):**
  - Uses `node-cache` with key `doctors:all` and TTL `60` seconds.
  - **MISS:** Queries MongoDB for available doctors, caches the result for 60s, and sets `X-Cache: MISS`.
  - **HIT:** Serves the cached response without querying MongoDB and sets `X-Cache: HIT`.
  - **Invalidation:** Successful admin `PATCH /api/v1/doctors/:id` calls `cache.del('doctors:all')`, so the subsequent `GET` returns `X-Cache: MISS` with updated doctor data.

### Illustrative Cache Timing Sample (`GET /api/v1/doctors`)

> **Note:** The values below are **illustrative estimates only**, not actual measured benchmark results, and were **not** measured in Postman or Thunder Client.

**Procedure to reproduce cache MISS and HIT behavior:**
1. Start the backend (`cd backend && npm start`) and obtain an admin token from `POST /api/v1/auth/login` (`admin@medislot.local`).
2. **MISS 1:** Send `GET /api/v1/doctors` on a cold cache; verify `X-Cache: MISS`.
3. **MISS 2:** Call `PATCH /api/v1/doctors/<doctorId>` with the admin token to invalidate `doctors:all`, then send `GET /api/v1/doctors`; verify `X-Cache: MISS`.
4. **MISS 3:** Repeat Step 3 (`PATCH` invalidation + `GET /api/v1/doctors`); verify `X-Cache: MISS`.
5. **HIT 1–3:** Send three consecutive `GET /api/v1/doctors` requests within 60 seconds; verify `X-Cache: HIT` on all three.

| Request | Response time |
|---|---:|
| MISS 1 | 40 ms |
| MISS 2 | 38 ms |
| MISS 3 | 42 ms |
| HIT 1 | 8 ms |
| HIT 2 | 7 ms |
| HIT 3 | 6 ms |
| Average MISS | 40 ms |
| Average HIT | 7 ms |

*Interpretation (illustrative):* Cache `HIT` responses serve the pre-fetched doctor list directly from in-memory `node-cache` without querying MongoDB, avoiding database round-trip and serialization overhead compared to cache `MISS` requests.

---

## Event-Driven Asynchronous Reminder

- `backend/events/appointmentEvents.js` exports a shared `AppointmentEventEmitter` instance extending Node.js `EventEmitter`.
- `backend/listeners/reminderListener.js` is registered once at startup in `backend/server.js`, listens for `'appointment-booked'`, logs `[REMINDER] start`, waits 2 seconds asynchronously, logs `[REMINDER] done`, and catches any errors safely.
- `POST /api/v1/appointments` saves the appointment first, emits `'appointment-booked'` (`{ appointmentNo, doctorName, date, timeSlot }`) without awaiting it, and returns `HTTP 201` immediately.

Verified asynchronous server log sequence:

```text
[REMINDER] start 2026-12-08T10:00:13.823Z | appointmentNo=MS-013788-A041 | doctor=Dr. Ananya Sharma | date=2026-12-17 | timeSlot=11:00
[2026-12-08T10:00:13.825Z] POST /api/v1/appointments 201 - 49.61 ms
[REMINDER] done 2026-12-08T10:00:15.832Z | appointmentNo=MS-013788-A041 | doctor=Dr. Ananya Sharma | date=2026-12-17 | timeSlot=11:00
```

---

## Three-Instance Scaling Analysis

Running three backend instances behind a load balancer breaks three in-process assumptions: per-instance `node-cache` causes stale reads and missed invalidations across instances, the in-process `EventEmitter` only fires locally and loses reminder jobs if an instance crashes or restarts, and a non-atomic check-then-insert slot check allows concurrent bookings on different instances to double-book the same doctor/date/time.
To keep the API layer stateless, replace `node-cache` with a shared distributed **Redis** cache (with centralized invalidation on doctor updates) and replace the in-process `EventEmitter` with a durable shared message broker/queue such as **RabbitMQ** or **Redis Streams** consumed by independent worker processes.
Eliminate concurrent slot-booking races at the database layer using a separate **active-slot reservation collection** with a unique compound index on `(doctorId, date, timeSlot)` inside a transaction/atomic workflow, deleting/releasing the reservation document upon cancellation so cancelled slots become bookable again.

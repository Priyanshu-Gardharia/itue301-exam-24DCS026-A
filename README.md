# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.


---

## MediSlot Clinic Appointment Booking System — Task 2

### Environment Configuration (`VITE_API_URL`)

The frontend connects to the Express backend via the Vite environment variable `VITE_API_URL` configured in [src/config/api.js](src/config/api.js):

- If `VITE_API_URL` is defined (for example in a local `.env` file, not committed), all API requests use that base URL.
- If `VITE_API_URL` is not defined, it falls back to `http://localhost:5000/api/v1`.

Example local `.env`:

```env
VITE_API_URL=http://localhost:5000/api/v1
```

### Frontend API Consumption

All protected requests include the `Authorization: Bearer <token>` header from `AuthContext` and handle `HTTP 401` by calling `logout()` and redirecting to `/`.

- **Authentication (`LoginPage`)**: Sends `POST /api/v1/auth/login` with JSON `{ email, password }`.
- **Doctor List (`BookAppointmentPage`)**: Loads doctors and consultation fees via `GET /api/v1/doctors` inside `useEffect()`.
- **Book Appointment (`BookAppointmentPage`)**: Submits `{ doctorId, date, timeSlot, visitType }` via `POST /api/v1/appointments`, prevents duplicate submissions while in flight, displays server errors (including `HTTP 409` slot conflicts), and displays the returned `appointmentNo`. Live fee calculation remains derived during render.
- **My Appointments (`MyAppointmentsPage`)**:
  - Fetches `GET /api/v1/appointments/my` inside `useEffect()` with `appointments`, `loading`, and `error` states (`loading` reset in `finally`), handling populated `doctorId` (`name`, `specialization`).
  - Filters appointments client-side by `Status` and `Visit Type` without mutating `appointments` or triggering additional API requests.
  - Cancels appointments via `PATCH /api/v1/appointments/:id/cancel` by matching `appointmentNo` to the appointment's MongoDB `_id`, then updates only that appointment in local state.

### Lazy Loading (`DoctorPanel`)

`DoctorPanel` is lazy-loaded in [src/App.jsx](src/App.jsx) using `React.lazy(() => import('./pages/DoctorPanel'))` wrapped in `<Suspense fallback={<p className="loading-fallback">Loading doctor tools…</p>}>` inside `<ProtectedRoute requiredRole="doctor">`.

Production build (`npm run build`) emits a separate on-demand chunk for `DoctorPanel`:
- `dist/assets/DoctorPanel-CVJsmxFz.js` (`0.99 kB` | `gzip: 0.44 kB`)

### Task 2 Performance Measurements (`npm run build`)

| Build | Main JavaScript bundle size |
|---|---|
| Before lazy loading | `277.55 kB` (`gzip: 86.92 kB`) |
| After lazy loading | `278.56 kB` (`gzip: 87.49 kB`) |

- **Before lazy loading**: Measured via a temporary static import of `DoctorPanel` in `src/App.jsx` (`32 modules transformed`, single JS bundle `dist/assets/index-CqRpbOXq.js`).
- **After lazy loading**: Measured with `React.lazy()` + `Suspense` restored (`33 modules transformed`, main bundle `dist/assets/index-BhSBoWoo.js` plus separate lazy chunk `dist/assets/DoctorPanel-CVJsmxFz.js` of `0.99 kB` / `gzip: 0.44 kB`). Because `DoctorPanel` is currently a lightweight placeholder, adding the first dynamic `import()` includes Vite's small module-preload helper in the main bundle while keeping `DoctorPanel` itself out of the initial load until `/doctor` is visited.

---

## MediSlot Clinic Appointment Booking System — Task 3 (Express REST API)

### Backend Setup & Installation

```powershell
cd backend
npm install
```

### Environment Variables & MongoDB Connection

Create `backend/.env` from `backend/.env.example` (do not commit `.env`):

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/medislot
JWT_SECRET=replace_with_a_strong_random_secret
```

Ensure MongoDB is running locally on port `27017` (or set `MONGO_URI` to your MongoDB Atlas/local URI).

### Seed Local Test Data & Start Backend

Seed local development accounts (`patient`, `doctor`, `admin`) and sample doctors:

```powershell
cd backend
npm run seed
```

Seeded local test accounts (password: `MediSlot@123`, configurable via `SEED_PASSWORD`):
- **Patient:** `patient@medislot.local` (`role: patient`)
- **Admin:** `admin@medislot.local` (`role: admin`)
- **Doctors (1:1 linked to `Doctor` records via `User.doctorId`):**
  - `ananya@medislot.local` → Dr. Ananya Sharma (`General Medicine`, `isAvailable: true`)
  - `neha@medislot.local` → Dr. Neha Kulkarni (`Pediatrics`, `isAvailable: true`)
  - `vikram@medislot.local` → Dr. Vikram Patel (`Dermatology`, `isAvailable: true`)
  - `rohan@medislot.local` → Dr. Rohan Mehta (`Orthopedics`, `isAvailable: false`)

The seed script is idempotent (`backend/utils/seed.js`): re-running `npm run seed` provisions accounts for every doctor in the seed list without duplicating doctors/users or overwriting existing patient/admin details.

Start the Express server:

```powershell
cd backend
npm start
```

(`npm start` runs `node server.js` and listens on `http://localhost:5000` by default.)

### REST API Endpoints (`/api/v1`)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Registers a `patient` account (`name`, `email`, `password`, `phone`), hashes password with `bcryptjs`, returns `201` (or `409` on duplicate email). |
| `POST` | `/api/v1/auth/login` | Public | Verifies credentials with `bcryptjs`, returns 1-hour JWT (`{ id, role }`) and safe user fields (`200`), or `401` on invalid credentials. |
| `GET` | `/api/v1/doctors` | Public | Returns available doctors (`name`, `specialization`, `consultationFee`, `isAvailable`). |
| `PATCH` | `/api/v1/doctors/:id` | Protected (`admin`) | Updates permitted doctor fields after validating ObjectId (`404` if missing). |
| `POST` | `/api/v1/appointments` | Protected (authenticated) | Validates `doctorId`, future/today `date` (normalized to UTC midnight), allowed `timeSlot`, `visitType`, rejects missing/unavailable doctors (`400`) & active slot conflicts (`409`, ignoring `cancelled`), computes `fee` server-side (`80%` rounded for `video`), generates unique `appointmentNo`, returns `201`. |
| `GET` | `/api/v1/appointments/my` | Protected (authenticated) | Returns appointments belonging only to `req.user.id`, sorted newest date first, with populated `doctorId` (`name`, `specialization`). |
| `GET` | `/api/v1/appointments/doctor` | Protected (`doctor`) | Returns appointments belonging exclusively to the logged-in doctor's `doctorId`, sorted chronologically, with safe `patientId` details (`name`, `email`, `phone`). |
| `PATCH` | `/api/v1/appointments/:id/cancel` | Protected (owner) | Allows a patient to cancel only their own `booked` appointment (`403` non-owner, `404` missing, `400` non-`booked`), making the slot rebookable. |
| `PATCH` | `/api/v1/appointments/:id/status` | Protected (`doctor`, `admin`) | Enforces forward-only clinical workflow transitions (`booked` → `checked-in` → `in-consultation` → `completed`, returning `400` on backward/skipped transitions or cancellation attempts). Doctors may only update appointments matching their linked `doctorId` (`403` otherwise); admins may update any appointment. |

### Authentication (`bcryptjs` & JWT) and Doctor Linking

- Passwords are never stored or returned in plain text. Registration hashes passwords using `bcryptjs` (`10` salt rounds), and `User.password` uses `select: false` plus a `toJSON` transform that strips `password`.
- `User.doctorId` (`ObjectId` ref `'Doctor'`) is required when `role === 'doctor'` and omitted/`null` for `patient` and `admin`.
- Login verifies the password with `bcrypt.compare` and signs a 1-hour JWT containing `{ id, role }` (plus `doctorId` for doctor accounts).
- On `PATCH /api/v1/appointments/:id/status`, `authGuard` + `authorize('doctor', 'admin')` validate the token and role, and the controller verifies `appointment.doctorId` matches the logged-in doctor's `doctorId` (`403` on mismatch).

### Middleware Pipeline

Registered in `backend/app.js` in exact order:
1. **`requestLogger`** (`backend/middleware/requestLogger.js`): Logs HTTP method, URL, final status code, and response time in ms using `res.on('finish')`.
2. **CORS & JSON parsing**: `cors()` and `express.json()`.
3. **API Routes** (`/api/v1/auth`, `/api/v1/doctors`, `/api/v1/appointments`), applying route-level **`authGuard`** (`Bearer` JWT verification -> `req.user`), **`authorize(...roles)`** (`403` role guard), and **`validateAppointment`** (pre-DB validation of ObjectId, non-past date, allowed slots, visit type).
4. **`notFoundHandler`** (`backend/middleware/errorHandler.js`): Returns structured `404` JSON for unknown routes.
5. **`errorHandler`** (`backend/middleware/errorHandler.js`): Centralized handling for malformed JSON (`400`), Mongoose validation/cast errors (`400`), duplicate keys (`409`), JWT errors (`401`), and unexpected errors (`500` without leaking stack traces).

### API Testing (Thunder Client / Postman & Automated Tests)

1. Run automated backend integration tests against MongoDB:
   ```powershell
   cd backend
   npm test
   ```
2. In **VS Code Thunder Client** or **Postman**:
   - `POST http://localhost:5000/api/v1/auth/login` with JSON `{ "email": "patient@medislot.local", "password": "<your-seed-password>" }` to copy the returned `token`.
   - Set header `Authorization: Bearer <token>` for protected routes (`GET /api/v1/appointments/my`, `POST /api/v1/appointments`, `PATCH /api/v1/appointments/:id/cancel`).
   - Test `GET http://localhost:5000/api/v1/doctors` to copy a doctor `_id` for booking.
   - Log in with a doctor account (`ananya@medislot.local`, `neha@medislot.local`, or `vikram@medislot.local`) to update that doctor's own appointments via `PATCH /api/v1/appointments/:id/status`, or log in with `admin@medislot.local` to test `PATCH /api/v1/doctors/:id` and any appointment status update.

### Richardson Maturity Model Assessment

- **Level 0 (POX / RPC over HTTP):** A single endpoint (e.g., `/api`) used purely as a transport tunnel for all operations.
- **Level 1 (Resources):** Distinct resource-oriented URIs (such as `/doctors`, `/appointments`, `/auth`) instead of a single endpoint.
- **Level 2 (HTTP Verbs & Status Codes):** Uses proper HTTP verbs (`GET`, `POST`, `PATCH`) paired with semantic HTTP status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`).
- **Level 3 (Hypermedia Controls / HATEOAS):** Responses embed hypermedia links/controls (`_links`) telling clients what actions can be performed next.

**MediSlot API Level:** **Level 2**. The API exposes clean resource URIs (`/api/v1/auth`, `/api/v1/doctors`, `/api/v1/appointments`) and consistently uses proper HTTP methods (`GET`, `POST`, `PATCH`) and status codes (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `500`). It does **not** reach Level 3 because JSON responses do not include HATEOAS hypermedia links (`_links`).

---

## MediSlot Clinic Appointment Booking System — Task 4 (Mongoose Validation & Business Rules)

### Schema Design & Compound Indexes

All three Mongoose schemas (`User`, `Doctor`, `Appointment`) enable `{ timestamps: true }`:

- **`User` (`backend/models/User.js`)**: `name` (required), `email` (required, unique, lowercase), `password` (required, `select: false`, stripped in `toJSON`), `phone` (required, validated as exactly 10 digits `/^\d{10}$/`), `role` (`patient` | `doctor` | `admin`, default `patient`), `doctorId` (required when `role === 'doctor'`).
- **`Doctor` (`backend/models/Doctor.js`)**: `name` (required), `specialization` (required), `consultationFee` (required, `min: 100`, `max: 5000`), `isAvailable` (`Boolean`, default `true`).
- **`Appointment` (`backend/models/Appointment.js`)**: `appointmentNo` (required, unique), `patientId` (required ref `User`), `doctorId` (required ref `Doctor`), `date` (required `Date`, normalized to UTC midnight), `timeSlot` (enum of 8 clinic slots `09:00`–`12:30`), `visitType` (`in-person` | `video`, default `in-person`), `fee` (`min: 0`), `status` (`booked` | `checked-in` | `in-consultation` | `completed` | `cancelled`, default `booked`).
- **Compound Indexes on `Appointment`**:
  - `{ doctorId: 1, date: 1, timeSlot: 1 }` (non-unique, allowing cancelled slots to be rebooked while speeding up active-conflict checks).
  - `{ patientId: 1, date: -1 }` (optimizes patient history queries sorted newest first).

### Real Validation-Error Example (`HTTP 400`)

When a registration request is sent to `POST /api/v1/auth/register` with an invalid 5-digit phone number (`"phone": "12345"`), Mongoose throws a `ValidationError` which `errorHandler` formats as `HTTP 400`:

```json
{
  "message": "Phone number must be exactly 10 digits.",
  "errors": [
    "Phone number must be exactly 10 digits."
  ]
}
```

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

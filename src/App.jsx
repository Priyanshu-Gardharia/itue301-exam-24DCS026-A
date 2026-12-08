import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import NavBar from './components/NavBar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import BookAppointmentPage from './pages/BookAppointmentPage';
import LoginPage from './pages/LoginPage';
import MyAppointmentsPage from './pages/MyAppointmentsPage';

const DoctorPanel = lazy(() => import('./pages/DoctorPanel'));

/**
 * Root application component configuring AuthProvider, NavBar, and React Router routes.
 */
function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app-shell">
          <NavBar />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<LoginPage />} />
              <Route
                path="/book"
                element={
                  <ProtectedRoute>
                    <BookAppointmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/my-appointments"
                element={
                  <ProtectedRoute>
                    <MyAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor"
                element={
                  <ProtectedRoute requiredRole="doctor">
                    <Suspense
                      fallback={
                        <p className="loading-fallback">Loading Doctor Panel...</p>
                      }
                    >
                      <DoctorPanel />
                    </Suspense>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;

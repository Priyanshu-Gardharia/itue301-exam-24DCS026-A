import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { buildApiUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';

/**
 * Authentication entry page compatible with the upcoming POST /api/v1/auth/login endpoint.
 */
function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { user, token, role, login } = useAuth();
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch(buildApiUrl('/auth/login'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Authentication API (/api/v1/auth/login) is not available yet.'
        );
      }

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.message || 'Login failed. Please check your credentials.');
      }

      const authUser = data.user ?? data.data?.user;
      const authToken = data.token ?? data.data?.token;

      if (!authUser || !authToken) {
        throw new Error('Invalid authentication response from server.');
      }

      login(authUser, authToken);

      if (authUser.role === 'doctor') {
        navigate('/doctor');
      } else {
        navigate('/my-appointments');
      }
    } catch (err) {
      setError(err.message || 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="page-container">
      <div className="eyebrow-bar">
        <span className="eyebrow-label">MediSlot Clinic • Patient &amp; Doctor Portal</span>
        <span className="eyebrow-note">Calm care. Clear scheduling.</span>
      </div>

      <header className="page-header">
        <h1 className="page-title">
          MediSlot <span className="page-title-accent">Login</span>
        </h1>
        <p className="page-subtitle">
          Sign in to book clinic or video consultations, track upcoming visits, and
          manage your care schedule in one place.
        </p>
      </header>

      <div className="editorial-split">
        <div>
          {token ? (
            <div className="card">
              <h2 className="card-title">Active Session</h2>
              <p>
                Signed in as <strong>{user?.name || user?.email || 'User'}</strong> ({role}).
              </p>
              <p className="mt-1">
                {role === 'doctor' ? (
                  <Link to="/doctor" className="btn-primary">
                    Go to Doctor Panel ↗
                  </Link>
                ) : (
                  <Link to="/my-appointments" className="btn-primary">
                    Go to My Appointments ↗
                  </Link>
                )}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="form-card">
              <div className="form-group">
                <label htmlFor="login-email">Email</label>
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>

              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? 'Signing in...' : 'Login ↗'}
              </button>
            </form>
          )}
        </div>

        <aside className="editorial-aside">
          <span className="editorial-aside-kicker">Clinic Care Standards</span>
          <h2>Thoughtful Appointments. Less Waiting.</h2>
          <p>
            Book in-person clinic visits or discounted video consultations with
            transparent consultation fees and real-time slot clarity.
          </p>
          <div className="editorial-pill-note">
            20% reduced consultation fee automatically applied on video visits.
          </div>
        </aside>
      </div>
    </section>
  );
}

export default LoginPage;

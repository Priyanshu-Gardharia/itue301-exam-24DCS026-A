import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Top navigation bar rendering role-appropriate React Router links and logout control.
 */
function NavBar() {
  const { user, token, role, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/');
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="navbar-brand">
          <Link to="/" className="brand-link">
            <svg
              className="brand-icon"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="3.5" />
              <line x1="12" y1="2.5" x2="12" y2="5.5" />
              <line x1="12" y1="18.5" x2="12" y2="21.5" />
              <line x1="2.5" y1="12" x2="5.5" y2="12" />
              <line x1="18.5" y1="12" x2="21.5" y2="12" />
              <line x1="5.3" y1="5.3" x2="7.4" y2="7.4" />
              <line x1="16.6" y1="16.6" x2="18.7" y2="18.7" />
              <line x1="18.7" y1="5.3" x2="16.6" y2="7.4" />
              <line x1="7.4" y1="16.6" x2="5.3" y2="18.7" />
            </svg>
            <span>medislot.</span>
          </Link>
        </div>

        <nav className="navbar-right" aria-label="Primary navigation">
          <div className="navbar-links">
            {!token && (
              <Link to="/" className="nav-link">
                Login
              </Link>
            )}

            {token && role !== 'doctor' && (
              <>
                <Link to="/book" className="nav-link">
                  Book Appointment
                </Link>
                <Link to="/my-appointments" className="nav-link">
                  My Appointments
                </Link>
              </>
            )}

            {token && role === 'doctor' && (
              <Link to="/doctor" className="nav-link">
                Doctor Panel
              </Link>
            )}
          </div>

          {token && (
            <div className="navbar-user">
              <span className="user-badge">
                <span>{user?.name || user?.email || 'User'}</span>
                <span className="user-role-tag">{role}</span>
              </span>
              <button type="button" onClick={handleLogout} className="btn-primary">
                Logout
              </button>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}

export default NavBar;

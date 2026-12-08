import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { buildApiUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';

const STATUS_COLOR_MAP = {
  booked: 'blue',
  'checked-in': 'teal',
  'in-consultation': 'orange',
  completed: 'green',
  cancelled: 'grey',
};

const VALID_STATUS_ACTIONS = {
  booked: [
    { nextStatus: 'checked-in', label: 'Check In', variant: 'btn-primary' },
  ],
  'checked-in': [
    {
      nextStatus: 'in-consultation',
      label: 'Start Consultation',
      variant: 'btn-primary',
    },
  ],
  'in-consultation': [
    { nextStatus: 'completed', label: 'Mark Completed', variant: 'btn-primary' },
  ],
  completed: [],
  cancelled: [],
};

function formatDateDDMMYYYY(dateValue) {
  if (!dateValue) {
    return '';
  }

  if (typeof dateValue === 'string') {
    const trimmed = dateValue.trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
      return trimmed;
    }

    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${day}/${month}/${year}`;
    }
  }

  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) {
    return String(dateValue);
  }

  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Doctor-only dashboard lazy-loaded via React.lazy and Suspense.
 */
function DoctorPanel() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!token) {
      return;
    }

    const controller = new AbortController();

    async function loadDoctorAppointments() {
      try {
        const response = await fetch(buildApiUrl('/appointments/doctor'), {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (response.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }

        const contentType = response.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? await response.json()
          : null;

        if (!response.ok) {
          throw new Error(
            data?.message || 'Unable to load doctor appointments. Please try again.'
          );
        }

        const list = Array.isArray(data)
          ? data
          : data?.appointments ?? data?.data ?? [];

        setError('');
        setAppointments(list);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(
            err.message || 'Unable to load doctor appointments. Please try again.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadDoctorAppointments();

    return () => controller.abort();
  }, [token, logout, navigate, reloadKey]);

  async function handleStatusChange(appointmentId, nextStatus) {
    if (!appointmentId || updatingId) {
      return;
    }

    setActionError('');
    setUpdatingId(appointmentId);

    try {
      const response = await fetch(
        buildApiUrl(`/appointments/${appointmentId}/status`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: nextStatus }),
        }
      );

      if (response.status === 401) {
        logout();
        navigate('/', { replace: true });
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json()
        : null;

      if (!response.ok) {
        throw new Error(
          data?.message || 'Unable to update appointment status. Please try again.'
        );
      }

      setReloadKey((prev) => prev + 1);
    } catch (err) {
      setActionError(
        err.message || 'Unable to update appointment status. Please try again.'
      );
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <section className="page-container">
      <div className="eyebrow-bar">
        <span className="eyebrow-label">
          Doctor Workspace • {user?.name || 'Assigned Schedule'}
        </span>
        <span className="eyebrow-note">Focused care delivery.</span>
      </div>

      <header className="page-header">
        <h1 className="page-title">
          Doctor <span className="page-title-accent">Panel</span>
        </h1>
        <p className="page-subtitle">
          View your assigned patient consultations and manage live appointment status
          transitions.
        </p>
      </header>

      {loading && (
        <p className="info-message" role="status">
          Loading your scheduled appointments...
        </p>
      )}

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      {actionError && (
        <p className="error-message" role="alert">
          {actionError}
        </p>
      )}

      {!loading && !error && appointments.length === 0 && (
        <div className="empty-state card">
          <p className="empty-state-title">No appointments scheduled.</p>
          <p className="muted-text">
            Appointments booked with you by patients will appear here automatically.
          </p>
        </div>
      )}

      {!loading && !error && appointments.length > 0 && (
        <div className="appointments-list">
          {appointments.map((appointment) => {
            const patient =
              appointment.patientId && typeof appointment.patientId === 'object'
                ? appointment.patientId
                : null;
            const badgeColor = STATUS_COLOR_MAP[appointment.status] || 'grey';
            const actions = VALID_STATUS_ACTIONS[appointment.status] || [];
            const isUpdating = updatingId === appointment._id;

            return (
              <article
                key={appointment._id ?? appointment.appointmentNo}
                className="appointment-card"
              >
                <div className="appointment-card-header">
                  <span className="appointment-no">#{appointment.appointmentNo}</span>
                  <div className="appointment-badges">
                    {appointment.visitType === 'video' && (
                      <span className="video-tag">VIDEO</span>
                    )}
                    <span className="status-badge" data-status-color={badgeColor}>
                      {appointment.status}
                    </span>
                  </div>
                </div>

                <div className="appointment-card-body">
                  <p className="appointment-detail-row">
                    <strong>Patient</strong>
                    <span>{patient?.name || 'Patient'}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Email</strong>
                    <span>{patient?.email || 'N/A'}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Phone</strong>
                    <span>{patient?.phone || 'N/A'}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Date</strong>
                    <span>{formatDateDDMMYYYY(appointment.date)}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Time Slot</strong>
                    <span>{appointment.timeSlot}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Visit Type</strong>
                    <span>{appointment.visitType}</span>
                  </p>
                  <p className="appointment-detail-row">
                    <strong>Fee</strong>
                    <span>₹{appointment.fee}</span>
                  </p>
                </div>

                {actions.length > 0 && (
                  <div className="appointment-card-actions doctor-card-actions">
                    {actions.map((action) => (
                      <button
                        key={action.nextStatus}
                        type="button"
                        className={action.variant}
                        disabled={Boolean(updatingId)}
                        onClick={() =>
                          handleStatusChange(appointment._id, action.nextStatus)
                        }
                      >
                        {isUpdating ? 'Updating...' : action.label}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default DoctorPanel;

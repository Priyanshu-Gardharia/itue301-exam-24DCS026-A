import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppointmentCard from '../components/AppointmentCard';
import { buildApiUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';

const STATUS_OPTIONS = [
  'All',
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

const VISIT_TYPE_OPTIONS = ['All', 'in-person', 'video'];

function getDoctorDisplayName(appointment) {
  if (appointment.doctorId && typeof appointment.doctorId === 'object') {
    const { name, specialization } = appointment.doctorId;
    if (name && specialization) {
      return `${name} (${specialization})`;
    }
    return name || 'Assigned Doctor';
  }
  return appointment.doctorName ?? appointment.doctor?.name ?? '';
}

/**
 * Patient appointments page with API loading, client-side filtering, and cancellation.
 */
function MyAppointmentsPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('All');
  const [visitTypeFilter, setVisitTypeFilter] = useState('All');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!token) {
      return;
    }

    const controller = new AbortController();

    async function fetchMyAppointments() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(buildApiUrl('/appointments/my'), {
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
        if (!response.ok || !contentType.includes('application/json')) {
          throw new Error('Unable to load your appointments. Please try again.');
        }

        const data = await response.json();
        const list = Array.isArray(data)
          ? data
          : data.appointments ?? data.data ?? [];

        setAppointments(list);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError('Unable to load your appointments. Please try again.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchMyAppointments();

    return () => controller.abort();
  }, [token, logout, navigate]);

  async function handleCancel(appointmentNo) {
    setActionError('');

    const targetAppointment = appointments.find(
      (item) => item.appointmentNo === appointmentNo
    );

    if (!targetAppointment?._id) {
      setActionError('Unable to cancel appointment: document ID not found.');
      return;
    }

    try {
      const response = await fetch(
        buildApiUrl(`/appointments/${targetAppointment._id}/cancel`),
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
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
          data?.message || 'Unable to cancel your appointment. Please try again.'
        );
      }

      const updated = data?.appointment ?? data?.data ?? data ?? {};

      setAppointments((prevAppointments) =>
        prevAppointments.map((item) => {
          const isMatch =
            item._id === targetAppointment._id ||
            item.appointmentNo === appointmentNo;

          if (!isMatch) {
            return item;
          }

          return {
            ...item,
            ...updated,
            status: updated.status ?? 'cancelled',
            doctorId:
              updated.doctorId && typeof updated.doctorId === 'object'
                ? updated.doctorId
                : item.doctorId,
          };
        })
      );
    } catch (err) {
      setActionError(
        err.message || 'Unable to cancel your appointment. Please try again.'
      );
    }
  }

  const filteredAppointments = appointments.filter(
    (a) =>
      (statusFilter === 'All' || a.status === statusFilter) &&
      (visitTypeFilter === 'All' || a.visitType === visitTypeFilter)
  );

  return (
    <section className="page-container">
      <div className="eyebrow-bar">
        <span className="eyebrow-label">Patient Records • Upcoming &amp; Past Visits</span>
        <span className="eyebrow-note">Every visit, organized clearly.</span>
      </div>

      <header className="page-header">
        <h1 className="page-title">
          My <span className="page-title-accent">Appointments</span>
        </h1>
        <p className="page-subtitle">
          Review scheduled clinic and video consultations, check live status badges, or
          cancel booked visits.
        </p>
      </header>

      {!loading && !error && appointments.length > 0 && (
        <div className="filter-bar card">
          <div className="filter-group">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label htmlFor="filter-visit-type">Visit Type</label>
            <select
              id="filter-visit-type"
              value={visitTypeFilter}
              onChange={(e) => setVisitTypeFilter(e.target.value)}
            >
              {VISIT_TYPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {loading && (
        <p className="info-message" role="status">
          Loading your appointments...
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
          <div className="empty-state-icon" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </div>
          <p className="empty-state-title">No appointments found.</p>
          <p className="muted-text">
            You do not have any clinic or video appointments booked yet.
          </p>
          <Link to="/book" className="btn-primary">
            Book an Appointment ↗
          </Link>
        </div>
      )}

      {!loading &&
        !error &&
        appointments.length > 0 &&
        filteredAppointments.length === 0 && (
          <div className="empty-state card">
            <p className="empty-state-title">
              No appointments match the selected filters.
            </p>
            <p className="muted-text">
              Try changing the status or visit type filter to view your other bookings.
            </p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setStatusFilter('All');
                setVisitTypeFilter('All');
              }}
            >
              Reset Filters
            </button>
          </div>
        )}

      {!loading && !error && filteredAppointments.length > 0 && (
        <div className="appointments-list">
          {filteredAppointments.map((appointment) => (
            <AppointmentCard
              key={appointment._id ?? appointment.appointmentNo ?? appointment.id}
              appointmentNo={appointment.appointmentNo}
              doctorName={getDoctorDisplayName(appointment)}
              date={appointment.date}
              timeSlot={appointment.timeSlot}
              visitType={appointment.visitType}
              status={appointment.status}
              fee={appointment.fee}
              onCancel={handleCancel}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default MyAppointmentsPage;

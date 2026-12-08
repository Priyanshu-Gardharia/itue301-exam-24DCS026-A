import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { buildApiUrl } from '../config/api';
import { useAuth } from '../context/AuthContext';

const ALLOWED_TIME_SLOTS = [
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '12:30',
];

/**
 * Controlled appointment booking form with API submission and render-derived live fee.
 */
function BookAppointmentPage() {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [doctorsError, setDoctorsError] = useState('');

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState('');
  const [timeSlot, setTimeSlot] = useState(ALLOWED_TIME_SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [bookedAppointmentNo, setBookedAppointmentNo] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function fetchDoctors() {
      setLoadingDoctors(true);
      setDoctorsError('');

      try {
        const headers = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        const response = await fetch(buildApiUrl('/doctors'), {
          headers,
          signal: controller.signal,
        });

        if (response.status === 401) {
          logout();
          navigate('/', { replace: true });
          return;
        }

        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) {
          throw new Error(
            'Unable to load doctors from GET /api/v1/doctors. Please try again.'
          );
        }

        const data = await response.json();
        const doctorList = Array.isArray(data)
          ? data
          : data.doctors ?? data.data ?? [];

        setDoctors(doctorList);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setDoctorsError(err.message || 'Failed to load doctors.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDoctors(false);
        }
      }
    }

    fetchDoctors();

    return () => controller.abort();
  }, [token, logout, navigate]);

  // Derived directly during render instead of storing in separate state.
  const selectedDoctor = doctors.find(
    (doctor) => String(doctor._id ?? doctor.id) === String(doctorId)
  );

  const payableFee = selectedDoctor
    ? visitType === 'video'
      ? Math.round(Number(selectedDoctor.consultationFee) * 0.8)
      : Number(selectedDoctor.consultationFee)
    : null;

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitting) {
      return;
    }

    setSubmitError('');
    setBookedAppointmentNo('');

    if (!doctorId || !date || !timeSlot || !visitType) {
      setSubmitError('Please complete all appointment fields.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(buildApiUrl('/appointments'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          doctorId,
          date,
          timeSlot,
          visitType,
        }),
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
        const fallbackError =
          response.status === 409
            ? 'This time slot is already booked. Please choose another slot.'
            : 'Unable to book appointment. Please try again.';
        throw new Error(data?.message || fallbackError);
      }

      const appointmentNo =
        data?.appointmentNo ??
        data?.appointment?.appointmentNo ??
        data?.data?.appointmentNo;

      if (!appointmentNo) {
        throw new Error('Booking succeeded, but no appointment number was returned.');
      }

      setBookedAppointmentNo(String(appointmentNo));
      setDoctorId('');
      setDate('');
      setTimeSlot(ALLOWED_TIME_SLOTS[0]);
      setVisitType('in-person');
    } catch (err) {
      setSubmitError(err.message || 'Unable to book appointment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-container">
      <div className="eyebrow-bar">
        <span className="eyebrow-label">Patient Scheduling • Morning Clinic Hours</span>
        <span className="eyebrow-note">In-person or video, your choice.</span>
      </div>

      <header className="page-header">
        <h1 className="page-title">
          Book <span className="page-title-accent">Appointment</span>
        </h1>
        <p className="page-subtitle">
          Choose your preferred doctor, consultation date, and 30-minute morning slot.
        </p>
      </header>

      {loadingDoctors && (
        <p className="info-message" role="status">
          Loading doctors...
        </p>
      )}
      {doctorsError && (
        <p className="error-message" role="alert">
          {doctorsError}
        </p>
      )}

      <form onSubmit={handleSubmit} className="form-card">
        <div className="form-grid">
          <div className="form-group">
            <label htmlFor="doctor-select">Doctor</label>
            <select
              id="doctor-select"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              disabled={loadingDoctors || submitting}
              required
            >
              <option value="">-- Select a doctor --</option>
              {doctors.map((doctor) => {
                const id = doctor._id ?? doctor.id;
                return (
                  <option key={id} value={id}>
                    {doctor.name}
                    {doctor.specialization ? ` — ${doctor.specialization}` : ''} (₹
                    {doctor.consultationFee})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="appointment-date">Date</label>
            <input
              id="appointment-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={submitting}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="time-slot-select">Time Slot</label>
            <select
              id="time-slot-select"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
              disabled={submitting}
              required
            >
              {ALLOWED_TIME_SLOTS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="visit-type-select">Visit Type</label>
            <select
              id="visit-type-select"
              value={visitType}
              onChange={(e) => setVisitType(e.target.value)}
              disabled={submitting}
              required
            >
              <option value="in-person">in-person</option>
              <option value="video">video</option>
            </select>
          </div>
        </div>

        <div className="fee-summary" aria-live="polite">
          <strong>Payable fee: ₹{payableFee !== null ? payableFee : '____'}</strong>
          <span className="fee-hint">
            {visitType === 'video'
              ? 'Estimated fee (20% video reduction; server confirms final fee)'
              : 'Estimated in-person fee (server confirms final fee)'}
          </span>
        </div>

        {submitError && (
          <p className="error-message" role="alert">
            {submitError}
          </p>
        )}

        {bookedAppointmentNo && (
          <div className="success-message" role="status">
            <p>
              <strong>Appointment booked!</strong> Your appointment number is{' '}
              <strong>#{bookedAppointmentNo}</strong>.
            </p>
            <Link to="/my-appointments" className="success-link">
              View in My Appointments ↗
            </Link>
          </div>
        )}

        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? 'Booking appointment...' : 'Confirm Booking ↗'}
        </button>
      </form>
    </section>
  );
}

export default BookAppointmentPage;

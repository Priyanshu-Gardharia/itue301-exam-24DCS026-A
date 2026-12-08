import { useEffect, useState } from 'react';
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
 * Controlled appointment booking form with render-derived live payable fee calculation.
 */
function BookAppointmentPage() {
  const { token } = useAuth();

  const [doctors, setDoctors] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [doctorsError, setDoctorsError] = useState('');

  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState('');
  const [timeSlot, setTimeSlot] = useState(ALLOWED_TIME_SLOTS[0]);
  const [visitType, setVisitType] = useState('in-person');
  const [submitMessage, setSubmitMessage] = useState('');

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

        const response = await fetch('/api/v1/doctors', {
          headers,
          signal: controller.signal,
        });

        const contentType = response.headers.get('content-type') || '';
        if (!response.ok || !contentType.includes('application/json')) {
          throw new Error(
            'Unable to load doctors from GET /api/v1/doctors (backend API not connected yet).'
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
        setLoadingDoctors(false);
      }
    }

    fetchDoctors();

    return () => controller.abort();
  }, [token]);

  // Derived directly during render instead of storing in separate state.
  const selectedDoctor = doctors.find(
    (doctor) => String(doctor._id ?? doctor.id) === String(doctorId)
  );

  const payableFee = selectedDoctor
    ? visitType === 'video'
      ? Math.round(Number(selectedDoctor.consultationFee) * 0.8)
      : Number(selectedDoctor.consultationFee)
    : null;

  function handleSubmit(event) {
    event.preventDefault();

    if (!doctorId || !date || !timeSlot || !visitType) {
      setSubmitMessage('Please complete all appointment fields.');
      return;
    }

    // Appointment POST submission will be implemented in Task 2.
    setSubmitMessage(
      'Form validated. Appointment submission will be connected in Task 2.'
    );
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
        <p className="info-message">Loading doctors...</p>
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
              required
            >
              <option value="">-- Select a doctor --</option>
              {doctors.map((doctor) => {
                const id = doctor._id ?? doctor.id;
                return (
                  <option key={id} value={id}>
                    {doctor.name} (₹{doctor.consultationFee})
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
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="time-slot-select">Time Slot</label>
            <select
              id="time-slot-select"
              value={timeSlot}
              onChange={(e) => setTimeSlot(e.target.value)}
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
              ? 'Video consultation includes 20% fee reduction'
              : 'Standard in-person clinic consultation fee'}
          </span>
        </div>

        {submitMessage && <p className="info-message">{submitMessage}</p>}

        <button type="submit" className="btn-primary">
          Confirm Booking ↗
        </button>
      </form>
    </section>
  );
}

export default BookAppointmentPage;

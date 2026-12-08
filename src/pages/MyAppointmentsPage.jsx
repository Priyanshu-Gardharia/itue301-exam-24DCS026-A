import { useState } from 'react';
import { Link } from 'react-router-dom';
import AppointmentCard from '../components/AppointmentCard';

/**
 * Patient appointments page prepared for Task 2 API fetching, filtering, and cancellation.
 */
function MyAppointmentsPage() {
  const [appointments] = useState([]);
  const [statusMessage, setStatusMessage] = useState('');

  function handleCancel(appointmentNo) {
    // Actual cancellation API call will be implemented in Task 2.
    setStatusMessage(
      `Cancel requested for appointment #${appointmentNo} (API integration in Task 2).`
    );
  }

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

      {statusMessage && <p className="info-message">{statusMessage}</p>}

      {appointments.length === 0 ? (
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
            Your booked clinic appointments will appear here once loaded from the server.
          </p>
          <Link to="/book" className="btn-primary">
            Book an Appointment ↗
          </Link>
        </div>
      ) : (
        <div className="appointments-list">
          {appointments.map((appointment) => (
            <AppointmentCard
              key={appointment.appointmentNo ?? appointment._id ?? appointment.id}
              appointmentNo={appointment.appointmentNo}
              doctorName={appointment.doctorName ?? appointment.doctor?.name ?? ''}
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

const STATUS_COLOR_MAP = {
  booked: 'blue',
  'checked-in': 'teal',
  'in-consultation': 'orange',
  completed: 'green',
  cancelled: 'grey',
};

/**
 * Formats an input date value (YYYY-MM-DD, ISO timestamp, or Date) as DD/MM/YYYY.
 */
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
 * Presentational card displaying a single appointment's details and cancel action.
 */
function AppointmentCard({
  appointmentNo,
  doctorName,
  date,
  timeSlot,
  visitType,
  status,
  fee,
  onCancel,
}) {
  const badgeColor = STATUS_COLOR_MAP[status] || 'grey';
  const formattedDate = formatDateDDMMYYYY(date);

  return (
    <article className="appointment-card">
      <div className="appointment-card-header">
        <span className="appointment-no">#{appointmentNo}</span>
        <div className="appointment-badges">
          {visitType === 'video' && (
            <span className="video-tag">VIDEO</span>
          )}
          <span className="status-badge" data-status-color={badgeColor}>
            {status}
          </span>
        </div>
      </div>

      <div className="appointment-card-body">
        <p className="appointment-detail-row">
          <strong>Doctor</strong>
          <span>{doctorName}</span>
        </p>
        <p className="appointment-detail-row">
          <strong>Date</strong>
          <span>{formattedDate}</span>
        </p>
        <p className="appointment-detail-row">
          <strong>Time Slot</strong>
          <span>{timeSlot}</span>
        </p>
        <p className="appointment-detail-row">
          <strong>Visit Type</strong>
          <span>{visitType}</span>
        </p>
        <p className="appointment-detail-row">
          <strong>Fee</strong>
          <span>₹{fee}</span>
        </p>
      </div>

      {status === 'booked' && (
        <div className="appointment-card-actions">
          <button
            type="button"
            className="btn-danger"
            onClick={() => onCancel && onCancel(appointmentNo)}
          >
            Cancel
          </button>
        </div>
      )}
    </article>
  );
}

export default AppointmentCard;

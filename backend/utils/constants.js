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

const VISIT_TYPES = ['in-person', 'video'];

const APPOINTMENT_STATUSES = [
  'booked',
  'checked-in',
  'in-consultation',
  'completed',
  'cancelled',
];

const USER_ROLES = ['patient', 'doctor', 'admin'];

// Allowed forward-only workflow transitions for PATCH /api/v1/appointments/:id/status
const STATUS_TRANSITIONS = {
  booked: ['checked-in'],
  'checked-in': ['in-consultation'],
  'in-consultation': ['completed'],
  completed: [],
  cancelled: [],
};

module.exports = {
  ALLOWED_TIME_SLOTS,
  VISIT_TYPES,
  APPOINTMENT_STATUSES,
  USER_ROLES,
  STATUS_TRANSITIONS,
};

const mongoose = require('mongoose');
const { ALLOWED_TIME_SLOTS, VISIT_TYPES } = require('../utils/constants');

/**
 * Parses a date string into a UTC midnight Date, rejecting invalid calendar dates.
 */
function parseAppointmentDate(rawDate) {
  if (!rawDate || typeof rawDate !== 'string') {
    return null;
  }

  const trimmed = rawDate.trim();
  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return null;
    }

    return parsed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

/**
 * Validates appointment booking input prior to any database access.
 */
function validateAppointment(req, res, next) {
  const { doctorId, date, timeSlot, visitType } = req.body || {};
  const errors = [];

  if (!doctorId) {
    errors.push('doctorId is required.');
  } else if (!mongoose.Types.ObjectId.isValid(doctorId)) {
    errors.push('doctorId must be a valid MongoDB ObjectId.');
  }

  if (!date) {
    errors.push('date is required.');
  } else {
    const parsedDate = parseAppointmentDate(String(date));
    if (!parsedDate) {
      errors.push('date must be a valid date.');
    } else {
      const now = new Date();
      const todayUtc = new Date(
        Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
      );

      if (parsedDate < todayUtc) {
        errors.push('Appointment date cannot be in the past.');
      } else {
        req.normalizedAppointmentDate = parsedDate;
      }
    }
  }

  if (!timeSlot) {
    errors.push('timeSlot is required.');
  } else if (!ALLOWED_TIME_SLOTS.includes(timeSlot)) {
    errors.push(
      `timeSlot must be one of: ${ALLOWED_TIME_SLOTS.join(', ')}.`
    );
  }

  if (!visitType) {
    errors.push('visitType is required.');
  } else if (!VISIT_TYPES.includes(visitType)) {
    errors.push(`visitType must be one of: ${VISIT_TYPES.join(', ')}.`);
  }

  if (errors.length > 0) {
    return res.status(400).json({
      message: errors[0],
      errors,
    });
  }

  return next();
}

module.exports = validateAppointment;

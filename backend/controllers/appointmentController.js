const crypto = require('crypto');
const mongoose = require('mongoose');
const appointmentEvents = require('../events/appointmentEvents');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const { APPOINTMENT_STATUSES, STATUS_TRANSITIONS } = require('../utils/constants');

function generateAppointmentNo() {
  const timePart = Date.now().toString().slice(-6);
  const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `MS-${timePart}-${randomPart}`;
}

/**
 * Books a new appointment for the authenticated patient with server-calculated fee.
 */
async function createAppointment(req, res, next) {
  try {
    const { doctorId, timeSlot, visitType } = req.body;
    const appointmentDate = req.normalizedAppointmentDate;

    const doctor = await Doctor.findById(doctorId);
    if (!doctor || !doctor.isAvailable) {
      return res.status(400).json({
        message: 'Selected doctor is unavailable or does not exist.',
      });
    }

    const existingBooking = await Appointment.findOne({
      doctorId,
      date: appointmentDate,
      timeSlot,
      status: { $ne: 'cancelled' },
    });

    if (existingBooking) {
      return res.status(409).json({
        message: 'This time slot is already booked. Please choose another slot.',
      });
    }

    const fee =
      visitType === 'video'
        ? Math.round(doctor.consultationFee * 0.8)
        : Math.round(doctor.consultationFee);

    const appointment = await Appointment.create({
      appointmentNo: generateAppointmentNo(),
      patientId: req.user.id,
      doctorId,
      date: appointmentDate,
      timeSlot,
      visitType,
      fee,
      status: 'booked',
    });

    await appointment.populate('doctorId', 'name specialization consultationFee');

    appointmentEvents.emit('appointment-booked', {
      appointmentNo: appointment.appointmentNo,
      doctorName: doctor.name,
      date: appointment.date.toISOString().slice(0, 10),
      timeSlot: appointment.timeSlot,
    });

    return res.status(201).json({
      message: 'Appointment booked successfully.',
      appointmentNo: appointment.appointmentNo,
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Returns appointments belonging exclusively to the logged-in patient.
 */
async function getMyAppointments(req, res, next) {
  try {
    const appointments = await Appointment.find({ patientId: req.user.id })
      .populate('doctorId', 'name specialization')
      .sort({ date: -1, timeSlot: -1 });

    return res.status(200).json({ appointments });
  } catch (err) {
    return next(err);
  }
}

/**
 * Returns appointments assigned exclusively to the logged-in doctor's doctorId.
 */
async function getDoctorAppointments(req, res, next) {
  try {
    let actorDoctorId = req.user.doctorId;
    if (!actorDoctorId) {
      const doctorUser = await User.findById(req.user.id).select('doctorId');
      actorDoctorId = doctorUser?.doctorId ? doctorUser.doctorId.toString() : null;
    }

    if (!actorDoctorId) {
      return res.status(403).json({
        message: 'Forbidden: no doctor profile is linked to this account.',
      });
    }

    const appointments = await Appointment.find({ doctorId: actorDoctorId })
      .populate('patientId', 'name email phone')
      .populate('doctorId', 'name specialization consultationFee')
      .sort({ date: 1, timeSlot: 1 });

    return res.status(200).json({ appointments });
  } catch (err) {
    return next(err);
  }
}

/**
 * Allows a patient to cancel their own appointment while its status is 'booked'.
 */
async function cancelAppointment(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: 'Invalid appointment ID format.',
      });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({
        message: 'Appointment not found.',
      });
    }

    if (appointment.patientId.toString() !== req.user.id) {
      return res.status(403).json({
        message: 'Forbidden: you can only cancel your own appointments.',
      });
    }

    if (appointment.status !== 'booked') {
      return res.status(400).json({
        message: `Cannot cancel an appointment with status '${appointment.status}'.`,
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization');

    return res.status(200).json({
      message: 'Appointment cancelled successfully.',
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * Updates appointment status following valid clinical workflow transitions (doctor/admin only).
 */
async function updateAppointmentStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: 'Invalid appointment ID format.',
      });
    }

    const { status } = req.body || {};
    if (!status || !APPOINTMENT_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `Status must be one of: ${APPOINTMENT_STATUSES.join(', ')}.`,
      });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({
        message: 'Appointment not found.',
      });
    }

    if (req.user.role === 'doctor') {
      let actorDoctorId = req.user.doctorId;
      if (!actorDoctorId) {
        const doctorUser = await User.findById(req.user.id).select('doctorId');
        actorDoctorId = doctorUser?.doctorId ? doctorUser.doctorId.toString() : null;
      }

      if (
        !actorDoctorId ||
        appointment.doctorId.toString() !== String(actorDoctorId)
      ) {
        return res.status(403).json({
          message:
            'Forbidden: doctors can only update status for their own appointments.',
        });
      }
    }

    const allowedNext = STATUS_TRANSITIONS[appointment.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Invalid status transition from '${appointment.status}' to '${status}'.`,
      });
    }

    appointment.status = status;
    await appointment.save();
    await appointment.populate('doctorId', 'name specialization consultationFee');

    return res.status(200).json({
      message: 'Appointment status updated successfully.',
      appointment,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createAppointment,
  getMyAppointments,
  getDoctorAppointments,
  cancelAppointment,
  updateAppointmentStatus,
};

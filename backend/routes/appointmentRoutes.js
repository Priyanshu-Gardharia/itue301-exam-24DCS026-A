const express = require('express');
const {
  cancelAppointment,
  createAppointment,
  getDoctorAppointments,
  getMyAppointments,
  updateAppointmentStatus,
} = require('../controllers/appointmentController');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateAppointment = require('../middleware/validateAppointment');

const router = express.Router();

router.post('/', authGuard, validateAppointment, createAppointment);
router.get('/my', authGuard, getMyAppointments);
router.get('/doctor', authGuard, authorize('doctor'), getDoctorAppointments);
router.patch('/:id/cancel', authGuard, cancelAppointment);
router.patch('/:id/status', authGuard, authorize('doctor', 'admin'), updateAppointmentStatus);

module.exports = router;

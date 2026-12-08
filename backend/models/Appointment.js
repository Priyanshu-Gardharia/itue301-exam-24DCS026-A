const mongoose = require('mongoose');
const {
  ALLOWED_TIME_SLOTS,
  APPOINTMENT_STATUSES,
  VISIT_TYPES,
} = require('../utils/constants');

const appointmentSchema = new mongoose.Schema(
  {
    appointmentNo: {
      type: String,
      required: [true, 'Appointment number is required.'],
      unique: true,
      trim: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required.'],
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: [true, 'Doctor reference is required.'],
    },
    date: {
      type: Date,
      required: [true, 'Appointment date is required.'],
    },
    timeSlot: {
      type: String,
      required: [true, 'Time slot is required.'],
      enum: {
        values: ALLOWED_TIME_SLOTS,
        message: 'Time slot must be one of the allowed morning clinic slots.',
      },
    },
    visitType: {
      type: String,
      required: [true, 'Visit type is required.'],
      enum: {
        values: VISIT_TYPES,
        message: 'Visit type must be either in-person or video.',
      },
      default: 'in-person',
    },
    fee: {
      type: Number,
      required: [true, 'Fee is required.'],
      min: [0, 'Fee cannot be negative.'],
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'booked',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

appointmentSchema.index({ doctorId: 1, date: 1, timeSlot: 1 });
appointmentSchema.index({ patientId: 1, date: -1 });

module.exports = mongoose.model('Appointment', appointmentSchema);

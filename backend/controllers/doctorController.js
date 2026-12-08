const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');

/**
 * Returns available doctors with safe public booking fields.
 */
async function getDoctors(_req, res, next) {
  try {
    const doctors = await Doctor.find({ isAvailable: true })
      .select('name specialization consultationFee isAvailable')
      .sort({ name: 1 });

    return res.status(200).json({ doctors });
  } catch (err) {
    return next(err);
  }
}

/**
 * Updates permitted doctor fields (admin only).
 */
async function updateDoctor(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: 'Invalid doctor ID format.',
      });
    }

    const allowedFields = ['name', 'specialization', 'consultationFee', 'isAvailable'];
    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'No valid doctor fields provided for update.',
      });
    }

    if (
      updates.consultationFee !== undefined &&
      (typeof updates.consultationFee !== 'number' ||
        Number.isNaN(updates.consultationFee))
    ) {
      return res.status(400).json({
        message: 'consultationFee must be a valid number between 100 and 5000.',
      });
    }

    const doctor = await Doctor.findByIdAndUpdate(id, updates, {
      new: true,
      runValidators: true,
    }).select('name specialization consultationFee isAvailable');

    if (!doctor) {
      return res.status(404).json({
        message: 'Doctor not found.',
      });
    }

    return res.status(200).json({
      message: 'Doctor updated successfully.',
      doctor,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDoctors,
  updateDoctor,
};

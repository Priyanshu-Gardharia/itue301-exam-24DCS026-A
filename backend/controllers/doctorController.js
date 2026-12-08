const mongoose = require('mongoose');
const Doctor = require('../models/Doctor');
const {
  cache,
  DOCTORS_CACHE_KEY,
  DOCTORS_CACHE_TTL_SECONDS,
} = require('../utils/cache');

/**
 * Returns available doctors with safe public booking fields and 60s in-memory caching.
 */
async function getDoctors(_req, res, next) {
  try {
    try {
      const cachedDoctors = cache.get(DOCTORS_CACHE_KEY);
      if (cachedDoctors !== undefined) {
        res.set('X-Cache', 'HIT');
        return res.status(200).json({ doctors: cachedDoctors });
      }
    } catch (cacheReadErr) {
      console.error('Cache read failed:', cacheReadErr.message);
    }

    const doctors = await Doctor.find({ isAvailable: true })
      .select('name specialization consultationFee isAvailable')
      .sort({ name: 1 })
      .lean();

    try {
      cache.set(DOCTORS_CACHE_KEY, doctors, DOCTORS_CACHE_TTL_SECONDS);
    } catch (cacheWriteErr) {
      console.error('Cache write failed:', cacheWriteErr.message);
    }

    res.set('X-Cache', 'MISS');
    return res.status(200).json({ doctors });
  } catch (err) {
    return next(err);
  }
}

/**
 * Updates permitted doctor fields (admin only) and invalidates the doctors cache.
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

    try {
      cache.del(DOCTORS_CACHE_KEY);
    } catch (cacheDeleteErr) {
      console.error('Cache invalidation failed:', cacheDeleteErr.message);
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

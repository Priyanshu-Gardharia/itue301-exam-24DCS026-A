const EventEmitter = require('events');

/**
 * Custom EventEmitter class for MediSlot appointment lifecycle events.
 */
class AppointmentEventEmitter extends EventEmitter {}

const appointmentEvents = new AppointmentEventEmitter();

module.exports = appointmentEvents;

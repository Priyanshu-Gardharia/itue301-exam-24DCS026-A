const appointmentEvents = require('../events/appointmentEvents');

const REMINDER_DELAY_MS = 2000;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Simulates an asynchronous 2-second SMS reminder without blocking HTTP responses.
 */
async function handleAppointmentBooked(payload, simulateDelay = delay) {
  try {
    const { appointmentNo, doctorName, date, timeSlot } = payload || {};
    console.log(
      `[REMINDER] start ${new Date().toISOString()} | appointmentNo=${appointmentNo} | doctor=${doctorName} | date=${date} | timeSlot=${timeSlot}`
    );

    await simulateDelay(REMINDER_DELAY_MS);

    console.log(
      `[REMINDER] done ${new Date().toISOString()} | appointmentNo=${appointmentNo} | doctor=${doctorName} | date=${date} | timeSlot=${timeSlot}`
    );
  } catch (err) {
    console.error(
      `[REMINDER] error ${new Date().toISOString()} | ${err?.message || err}`
    );
  }
}

if (appointmentEvents.listenerCount('appointment-booked') === 0) {
  appointmentEvents.on('appointment-booked', (payload) => {
    Promise.resolve(handleAppointmentBooked(payload)).catch((err) => {
      console.error(
        `[REMINDER] unhandled listener error ${new Date().toISOString()} | ${err?.message || err}`
      );
    });
  });
}

module.exports = {
  handleAppointmentBooked,
  REMINDER_DELAY_MS,
};

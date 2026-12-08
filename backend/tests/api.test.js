const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'medislot_test_secret_key';
process.env.NODE_ENV = 'test';

const app = require('../app');
const connectDB = require('../config/db');
const EventEmitter = require('node:events');
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const User = require('../models/User');
const appointmentEvents = require('../events/appointmentEvents');
const {
  handleAppointmentBooked,
  REMINDER_DELAY_MS,
} = require('../listeners/reminderListener');
const {
  cache,
  DOCTORS_CACHE_KEY,
  DOCTORS_CACHE_TTL_SECONDS,
} = require('../utils/cache');
const { seedDatabase } = require('../utils/seed');

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/medislot_task3_test';

let server;
let baseUrl;
let patientToken;
let secondPatientToken;
let doctorToken;
let adminToken;
let availableDoctor;
let oddFeeDoctor;
let unavailableDoctor;
let bookedAppointmentId;
let videoAppointmentId;

function getFutureDateString(daysAhead = 5) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

function getPastDateString(daysAgo = 3) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function apiRequest(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, headers: response.headers, body };
}

before(async () => {
  await connectDB(TEST_MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Doctor.deleteMany({}),
    Appointment.deleteMany({}),
  ]);

  const hashedPassword = await bcrypt.hash('TestPass@123', 10);

  const [doctorUser, adminUser] = await User.create([
    {
      name: 'Dr. Test',
      email: 'doctor@test.local',
      password: hashedPassword,
      phone: '9000000001',
      role: 'doctor',
      doctorId: new mongoose.Types.ObjectId(),
    },
    {
      name: 'Admin Test',
      email: 'admin@test.local',
      password: hashedPassword,
      phone: '9000000002',
      role: 'admin',
    },
  ]);

  [availableDoctor, oddFeeDoctor, unavailableDoctor] = await Doctor.create([
    {
      name: 'Dr. Sharma',
      specialization: 'General Medicine',
      consultationFee: 500,
      isAvailable: true,
    },
    {
      name: 'Dr. Rounding',
      specialization: 'Cardiology',
      consultationFee: 551,
      isAvailable: true,
    },
    {
      name: 'Dr. Leave',
      specialization: 'Orthopedics',
      consultationFee: 600,
      isAvailable: false,
    },
  ]);

  doctorUser.doctorId = oddFeeDoctor._id;
  await doctorUser.save();

  doctorToken = jwt.sign(
    {
      id: doctorUser._id.toString(),
      role: doctorUser.role,
      doctorId: oddFeeDoctor._id.toString(),
    },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  adminToken = jwt.sign(
    { id: adminUser._id.toString(), role: adminUser.role },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('1. POST /auth/register registers patient, hashes password, forces role=patient, hides hash', async () => {
  const res = await apiRequest('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Asha',
      email: 'Asha@Test.Local',
      password: 'Password123',
      phone: '9123456789',
      role: 'admin',
    }),
  });

  assert.equal(res.status, 201);
  assert.equal(res.body.user.email, 'asha@test.local');
  assert.equal(res.body.user.role, 'patient');
  assert.equal(res.body.user.password, undefined);

  const dbUser = await User.findOne({ email: 'asha@test.local' }).select('+password');
  assert.notEqual(dbUser.password, 'Password123');
  assert.ok(await bcrypt.compare('Password123', dbUser.password));
});

test('2. POST /auth/register rejects duplicate email with 409', async () => {
  const res = await apiRequest('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Asha Duplicate',
      email: 'asha@test.local',
      password: 'Password123',
      phone: '9123456789',
    }),
  });

  assert.equal(res.status, 409);
});

test('3. POST /auth/login returns 1h JWT and safe user info; rejects wrong password with 401', async () => {
  const badRes = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'asha@test.local',
      password: 'WrongPassword',
    }),
  });
  assert.equal(badRes.status, 401);

  const okRes = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'asha@test.local',
      password: 'Password123',
    }),
  });

  assert.equal(okRes.status, 200);
  assert.ok(okRes.body.token);
  assert.equal(okRes.body.user.password, undefined);
  assert.equal(okRes.body.user.role, 'patient');

  const decoded = jwt.verify(okRes.body.token, process.env.JWT_SECRET);
  assert.equal(decoded.role, 'patient');
  assert.equal(decoded.exp - decoded.iat, 3600);

  patientToken = okRes.body.token;

  // Register and log in a second patient for ownership isolation tests
  await apiRequest('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Ravi',
      email: 'ravi@test.local',
      password: 'Password123',
      phone: '9123456780',
    }),
  });
  const secondLogin = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'ravi@test.local',
      password: 'Password123',
    }),
  });
  secondPatientToken = secondLogin.body.token;
});

test('4. AuthGuard rejects missing, malformed, and expired/invalid tokens with 401', async () => {
  const missingRes = await apiRequest('/appointments/my');
  assert.equal(missingRes.status, 401);

  const badRes = await apiRequest('/appointments/my', {
    headers: { Authorization: 'Bearer not-a-valid-jwt' },
  });
  assert.equal(badRes.status, 401);
  assert.ok(!JSON.stringify(badRes.body).includes(process.env.JWT_SECRET));

  const expiredToken = jwt.sign(
    { id: new mongoose.Types.ObjectId().toString(), role: 'patient' },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  const expiredRes = await apiRequest('/appointments/my', {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);
});

test('5. GET /doctors and PATCH /doctors/:id enforce role authorization and safe fields', async () => {
  const listRes = await apiRequest('/doctors');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.doctors.length, 2);
  assert.ok(listRes.body.doctors.every((d) => d.isAvailable === true));

  const patientPatch = await apiRequest(`/doctors/${availableDoctor._id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({ consultationFee: 1 }),
  });
  assert.equal(patientPatch.status, 403);

  const missingDocPatch = await apiRequest(
    `/doctors/${new mongoose.Types.ObjectId()}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ consultationFee: 550 }),
    }
  );
  assert.equal(missingDocPatch.status, 404);

  const adminPatch = await apiRequest(`/doctors/${availableDoctor._id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ consultationFee: 550 }),
  });
  assert.equal(adminPatch.status, 200);
  assert.equal(adminPatch.body.doctor.consultationFee, 550);
});

test('6. validateAppointment rejects invalid doctorId, past date, invalid slot, and invalid visitType', async () => {
  const futureDate = getFutureDateString(4);

  const invalidDoctorId = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: 'invalid-id',
      date: futureDate,
      timeSlot: '09:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(invalidDoctorId.status, 400);

  const pastDateRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: getPastDateString(2),
      timeSlot: '09:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(pastDateRes.status, 400);

  const badSlotRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: futureDate,
      timeSlot: '15:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(badSlotRes.status, 400);

  const badVisitRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: futureDate,
      timeSlot: '09:00',
      visitType: 'home-visit',
    }),
  });
  assert.equal(badVisitRes.status, 400);

  const unavailableDocRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: unavailableDoctor._id.toString(),
      date: futureDate,
      timeSlot: '09:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(unavailableDocRes.status, 400);
});

test('7. POST /appointments creates in-person and video appointments with server-calculated rounded fees and 409 conflicts', async () => {
  const futureDate = getFutureDateString(6);

  const inPersonRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: futureDate,
      timeSlot: '10:00',
      visitType: 'in-person',
      fee: 1, // ignored by server
      status: 'completed', // ignored by server
    }),
  });

  assert.equal(inPersonRes.status, 201);
  assert.ok(inPersonRes.body.appointmentNo);
  assert.equal(inPersonRes.body.appointment.fee, 550);
  assert.equal(inPersonRes.body.appointment.status, 'booked');
  bookedAppointmentId = inPersonRes.body.appointment._id;

  const conflictRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secondPatientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: futureDate,
      timeSlot: '10:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(conflictRes.status, 409);

  // 551 * 0.8 = 440.8 -> rounds to 441
  const videoRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: oddFeeDoctor._id.toString(),
      date: futureDate,
      timeSlot: '11:30',
      visitType: 'video',
    }),
  });

  assert.equal(videoRes.status, 201);
  assert.equal(videoRes.body.appointment.fee, 441);
  videoAppointmentId = videoRes.body.appointment._id;
});

test('8. GET /appointments/my returns only the logged-in patient appointments with populated doctorId', async () => {
  const firstPatientRes = await apiRequest('/appointments/my', {
    headers: { Authorization: `Bearer ${patientToken}` },
  });
  assert.equal(firstPatientRes.status, 200);
  assert.equal(firstPatientRes.body.appointments.length, 2);
  assert.ok(firstPatientRes.body.appointments[0].doctorId.name);
  assert.ok(firstPatientRes.body.appointments[0].doctorId.specialization);
  assert.ok(!JSON.stringify(firstPatientRes.body).includes('password'));

  const secondPatientRes = await apiRequest('/appointments/my', {
    headers: { Authorization: `Bearer ${secondPatientToken}` },
  });
  assert.equal(secondPatientRes.status, 200);
  assert.equal(secondPatientRes.body.appointments.length, 0);
});

test('9. PATCH /appointments/:id/cancel enforces ownership and booked-only cancellation', async () => {
  const otherPatientCancel = await apiRequest(
    `/appointments/${bookedAppointmentId}/cancel`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${secondPatientToken}` },
    }
  );
  assert.equal(otherPatientCancel.status, 403);

  const okCancel = await apiRequest(
    `/appointments/${bookedAppointmentId}/cancel`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${patientToken}` },
    }
  );
  assert.equal(okCancel.status, 200);
  assert.equal(okCancel.body.appointment.status, 'cancelled');
  assert.ok(okCancel.body.appointment.doctorId.name);

  const repeatCancel = await apiRequest(
    `/appointments/${bookedAppointmentId}/cancel`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${patientToken}` },
    }
  );
  assert.equal(repeatCancel.status, 400);
});

test('10. PATCH /appointments/:id/status enforces doctor/admin role and valid transitions', async () => {
  const patientStatusRes = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({ status: 'checked-in' }),
    }
  );
  assert.equal(patientStatusRes.status, 403);

  const invalidStatusValue = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({ status: 'unknown-status' }),
    }
  );
  assert.equal(invalidStatusValue.status, 400);

  const checkedInRes = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({ status: 'checked-in' }),
    }
  );
  assert.equal(checkedInRes.status, 200);
  assert.equal(checkedInRes.body.appointment.status, 'checked-in');

  const inConsultRes = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({ status: 'in-consultation' }),
    }
  );
  assert.equal(inConsultRes.status, 200);

  const completedRes = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'completed' }),
    }
  );
  assert.equal(completedRes.status, 200);

  const invalidTransition = await apiRequest(
    `/appointments/${videoAppointmentId}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${doctorToken}`,
      },
      body: JSON.stringify({ status: 'booked' }),
    }
  );
  assert.equal(invalidTransition.status, 400);
});

test('11. Unknown routes return 404 and malformed JSON triggers structured global error handler', async () => {
  const notFoundRes = await apiRequest('/does-not-exist');
  assert.equal(notFoundRes.status, 404);
  assert.ok(notFoundRes.body.message.includes('Route not found'));

  const malformedJsonRes = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"email": "bad-json"',
  });
  assert.equal(malformedJsonRes.status, 400);
  assert.equal(malformedJsonRes.body.message, 'Malformed JSON in request body.');
  assert.equal(malformedJsonRes.body.stack, undefined);
});

test('12. User schema requires doctorId only when role === doctor', async () => {
  const doctorWithoutId = new User({
    name: 'Dr. Missing Ref',
    email: 'missingref@test.local',
    password: 'hashedpassword',
    phone: '9000000099',
    role: 'doctor',
  });
  await assert.rejects(() => doctorWithoutId.validate(), /doctorId is required/);

  const patientWithoutId = new User({
    name: 'Patient Ok',
    email: 'patientok@test.local',
    password: 'hashedpassword',
    phone: '9000000098',
    role: 'patient',
  });
  await patientWithoutId.validate();
});

test('13. Idempotent seed provisions all doctor login accounts and enforces doctor-specific ownership', async () => {
  await seedDatabase({ manageConnection: false });

  // Customize existing patient phone to verify repeat seed preserves existing user fields
  await User.updateOne(
    { email: 'patient@medislot.local' },
    { $set: { phone: '9998887776' } }
  );

  // Repeat seed run must remain idempotent with zero duplicate users/doctors
  await seedDatabase({ manageConnection: false });

  const doctorProfiles = await Doctor.find({
    name: { $in: ['Dr. Ananya Sharma', 'Dr. Neha Kulkarni', 'Dr. Vikram Patel'] },
  });
  assert.equal(doctorProfiles.length, 3);

  const preservedPatient = await User.findOne({ email: 'patient@medislot.local' });
  assert.equal(preservedPatient.phone, '9998887776');

  const doctorAccounts = [
    { email: 'ananya@medislot.local', name: 'Dr. Ananya Sharma' },
    { email: 'neha@medislot.local', name: 'Dr. Neha Kulkarni' },
    { email: 'vikram@medislot.local', name: 'Dr. Vikram Patel' },
  ];

  const sessions = {};
  for (const docInfo of doctorAccounts) {
    const loginRes = await apiRequest('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: docInfo.email,
        password: process.env.SEED_PASSWORD || 'MediSlot@123',
      }),
    });

    assert.equal(loginRes.status, 200, `${docInfo.email} should log in`);
    assert.equal(loginRes.body.user.role, 'doctor');
    assert.ok(loginRes.body.user.doctorId, `${docInfo.email} has doctorId`);

    const matchingDoctor = doctorProfiles.find((d) => d.name === docInfo.name);
    assert.equal(
      String(loginRes.body.user.doctorId),
      String(matchingDoctor._id),
      `${docInfo.email} links to ${docInfo.name}`
    );

    const decoded = jwt.verify(loginRes.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.doctorId, String(matchingDoctor._id));

    sessions[docInfo.email] = {
      token: loginRes.body.token,
      doctorId: String(matchingDoctor._id),
    };
  }

  // Book one appointment for each of the three seeded doctors
  const bookingDate = getFutureDateString(10);
  const appointmentsByEmail = {};

  for (const [idx, docInfo] of doctorAccounts.entries()) {
    const bookRes = await apiRequest('/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        doctorId: sessions[docInfo.email].doctorId,
        date: bookingDate,
        timeSlot: idx === 0 ? '09:00' : idx === 1 ? '09:30' : '10:00',
        visitType: 'in-person',
      }),
    });

    assert.equal(bookRes.status, 201);
    appointmentsByEmail[docInfo.email] = bookRes.body.appointment._id;
  }

  // Cross-doctor updates MUST fail with 403
  const ananyaOnNeha = await apiRequest(
    `/appointments/${appointmentsByEmail['neha@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessions['ananya@medislot.local'].token}`,
      },
      body: JSON.stringify({ status: 'checked-in' }),
    }
  );
  assert.equal(ananyaOnNeha.status, 403);

  const nehaOnVikram = await apiRequest(
    `/appointments/${appointmentsByEmail['vikram@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessions['neha@medislot.local'].token}`,
      },
      body: JSON.stringify({ status: 'checked-in' }),
    }
  );
  assert.equal(nehaOnVikram.status, 403);

  const vikramOnAnanya = await apiRequest(
    `/appointments/${appointmentsByEmail['ananya@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessions['vikram@medislot.local'].token}`,
      },
      body: JSON.stringify({ status: 'checked-in' }),
    }
  );
  assert.equal(vikramOnAnanya.status, 403);

  // Each doctor CAN update their own appointment
  for (const docInfo of doctorAccounts) {
    const ownRes = await apiRequest(
      `/appointments/${appointmentsByEmail[docInfo.email]}/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessions[docInfo.email].token}`,
        },
        body: JSON.stringify({ status: 'checked-in' }),
      }
    );
    assert.equal(ownRes.status, 200);
    assert.equal(ownRes.body.appointment.status, 'checked-in');
  }

  // Admin can update any doctor's appointment
  const seededAdminLogin = await apiRequest('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'admin@medislot.local',
      password: process.env.SEED_PASSWORD || 'MediSlot@123',
    }),
  });
  assert.equal(seededAdminLogin.status, 200);

  const adminInConsult = await apiRequest(
    `/appointments/${appointmentsByEmail['neha@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${seededAdminLogin.body.token}`,
      },
      body: JSON.stringify({ status: 'in-consultation' }),
    }
  );
  assert.equal(adminInConsult.status, 200);

  const adminCompleted = await apiRequest(
    `/appointments/${appointmentsByEmail['neha@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${seededAdminLogin.body.token}`,
      },
      body: JSON.stringify({ status: 'completed' }),
    }
  );
  assert.equal(adminCompleted.status, 200);

  // Completed appointments cannot be reopened
  const reopenRes = await apiRequest(
    `/appointments/${appointmentsByEmail['neha@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessions['neha@medislot.local'].token}`,
      },
      body: JSON.stringify({ status: 'in-consultation' }),
    }
  );
  assert.equal(reopenRes.status, 400);

  // Status endpoint cannot cancel appointments (must use separate /cancel route)
  const cancelViaStatusRes = await apiRequest(
    `/appointments/${appointmentsByEmail['ananya@medislot.local']}/status`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sessions['ananya@medislot.local'].token}`,
      },
      body: JSON.stringify({ status: 'cancelled' }),
    }
  );
  assert.equal(cancelViaStatusRes.status, 400);
});


test('14. GET /appointments/doctor returns only logged-in doctor appointments with safe patient info and rejects non-doctors', async () => {
  const unauthRes = await apiRequest('/appointments/doctor');
  assert.equal(unauthRes.status, 401);

  const patientRes = await apiRequest('/appointments/doctor', {
    headers: { Authorization: `Bearer ${patientToken}` },
  });
  assert.equal(patientRes.status, 403);

  const adminRes = await apiRequest('/appointments/doctor', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminRes.status, 403);

  // Doctor with no appointments receives empty array
  const emptyDoc = await Doctor.create({
    name: 'Dr. Empty',
    specialization: 'ENT',
    consultationFee: 400,
    isAvailable: true,
  });
  const emptyDocUser = await User.create({
    name: 'Dr. Empty',
    email: 'empty@test.local',
    password: await bcrypt.hash('Password123', 10),
    phone: '9000000055',
    role: 'doctor',
    doctorId: emptyDoc._id,
  });
  const emptyDocToken = jwt.sign(
    {
      id: emptyDocUser._id.toString(),
      role: 'doctor',
      doctorId: emptyDoc._id.toString(),
    },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
  const emptyRes = await apiRequest('/appointments/doctor', {
    headers: { Authorization: `Bearer ${emptyDocToken}` },
  });
  assert.equal(emptyRes.status, 200);
  assert.deepEqual(emptyRes.body.appointments, []);

  // Log in as Neha, Ananya, and Vikram
  const loginDoctor = async (email) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password: process.env.SEED_PASSWORD || 'MediSlot@123',
      }),
    });
    assert.equal(res.status, 200);
    return res.body;
  };

  const nehaSession = await loginDoctor('neha@medislot.local');
  const ananyaSession = await loginDoctor('ananya@medislot.local');
  const vikramSession = await loginDoctor('vikram@medislot.local');

  // Neha sees only Neha's appointment, with safe patient info (no password)
  const nehaApptsRes = await apiRequest('/appointments/doctor', {
    headers: { Authorization: `Bearer ${nehaSession.token}` },
  });
  assert.equal(nehaApptsRes.status, 200);
  assert.equal(nehaApptsRes.body.appointments.length, 1);
  const nehaAppt = nehaApptsRes.body.appointments[0];
  assert.equal(String(nehaAppt.doctorId._id), String(nehaSession.user.doctorId));
  assert.equal(nehaAppt.patientId.name, 'Asha');
  assert.equal(nehaAppt.patientId.email, 'asha@test.local');
  assert.equal(nehaAppt.patientId.phone, '9123456789');
  assert.equal(nehaAppt.patientId.password, undefined);
  assert.ok(!JSON.stringify(nehaApptsRes.body).includes('password'));

  // Ananya and Vikram cannot see Neha's appointment even if querying with ?doctorId=nehaId
  const ananyaApptsRes = await apiRequest(
    `/appointments/doctor?doctorId=${nehaSession.user.doctorId}`,
    { headers: { Authorization: `Bearer ${ananyaSession.token}` } }
  );
  assert.equal(ananyaApptsRes.status, 200);
  assert.equal(ananyaApptsRes.body.appointments.length, 1);
  assert.equal(
    String(ananyaApptsRes.body.appointments[0].doctorId._id),
    String(ananyaSession.user.doctorId)
  );

  const vikramApptsRes = await apiRequest(
    `/appointments/doctor?doctorId=${nehaSession.user.doctorId}`,
    { headers: { Authorization: `Bearer ${vikramSession.token}` } }
  );
  assert.equal(vikramApptsRes.status, 200);
  assert.equal(vikramApptsRes.body.appointments.length, 1);
  assert.equal(
    String(vikramApptsRes.body.appointments[0].doctorId._id),
    String(vikramSession.user.doctorId)
  );
});


test('15. Task 4 schema validation, compound indexes, rebooking cancelled slots, and newest-first sorting', async () => {
  // 10-digit phone validation via Mongoose ValidationError -> 400 + errors array
  const badPhoneRes = await apiRequest('/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Invalid Phone',
      email: 'badphone@test.local',
      password: 'Password123',
      phone: '12345',
    }),
  });
  assert.equal(badPhoneRes.status, 400);
  assert.ok(Array.isArray(badPhoneRes.body.errors));
  assert.ok(badPhoneRes.body.errors[0].includes('10 digits'));

  // Doctor consultationFee min 100 / max 5000 validation -> 400 + errors array
  const lowFeeRes = await apiRequest(`/doctors/${availableDoctor._id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ consultationFee: 50 }),
  });
  assert.equal(lowFeeRes.status, 400);
  assert.ok(Array.isArray(lowFeeRes.body.errors));

  const highFeeRes = await apiRequest(`/doctors/${availableDoctor._id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ consultationFee: 6000 }),
  });
  assert.equal(highFeeRes.status, 400);

  // Missing doctor on POST /appointments -> HTTP 400
  const missingDocBooking = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${patientToken}`,
    },
    body: JSON.stringify({
      doctorId: new mongoose.Types.ObjectId().toString(),
      date: getFutureDateString(12),
      timeSlot: '09:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(missingDocBooking.status, 400);

  // Seed includes at least 3 doctors and at least 1 unavailable doctor
  const unavailableSeedDoc = await Doctor.findOne({ isAvailable: false });
  assert.ok(unavailableSeedDoc, 'At least one doctor has isAvailable: false');

  // Rebooking a previously cancelled slot succeeds (bookedAppointmentId was cancelled in Test 9)
  const rebookRes = await apiRequest('/appointments', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secondPatientToken}`,
    },
    body: JSON.stringify({
      doctorId: availableDoctor._id.toString(),
      date: getFutureDateString(6),
      timeSlot: '10:00',
      visitType: 'in-person',
    }),
  });
  assert.equal(rebookRes.status, 201);
  assert.ok(rebookRes.body.appointment.createdAt);
  assert.ok(rebookRes.body.appointment.updatedAt);

  // GET /appointments/my sorts newest date first and populates doctorId (name, specialization)
  const myRes = await apiRequest('/appointments/my', {
    headers: { Authorization: `Bearer ${patientToken}` },
  });
  assert.equal(myRes.status, 200);
  assert.ok(myRes.body.appointments.length >= 2);
  const firstDate = new Date(myRes.body.appointments[0].date).getTime();
  const lastDate = new Date(
    myRes.body.appointments[myRes.body.appointments.length - 1].date
  ).getTime();
  assert.ok(firstDate >= lastDate, 'Appointments sorted newest date first');
  assert.equal(myRes.body.appointments[0].doctorId.consultationFee, undefined);

  // Verify Appointment schema compound indexes exist and are non-unique
  const indexes = await Appointment.collection.indexes();
  const hasSlotIndex = indexes.some(
    (idx) =>
      idx.key.doctorId === 1 &&
      idx.key.date === 1 &&
      idx.key.timeSlot === 1 &&
      !idx.unique
  );
  const hasPatientSortIndex = indexes.some(
    (idx) => idx.key.patientId === 1 && idx.key.date === -1
  );
  assert.ok(hasSlotIndex, 'Non-unique { doctorId: 1, date: 1, timeSlot: 1 } index exists');
  assert.ok(hasPatientSortIndex, '{ patientId: 1, date: -1 } index exists');
});


test('16. GET /doctors caches with 60s TTL, returns X-Cache MISS/HIT without extra DB queries, invalidates on PATCH, and handles cache errors', async () => {
  assert.equal(DOCTORS_CACHE_KEY, 'doctors:all');
  assert.equal(DOCTORS_CACHE_TTL_SECONDS, 60);

  cache.del(DOCTORS_CACHE_KEY);

  // 1st GET -> MISS
  const missRes = await apiRequest('/doctors');
  assert.equal(missRes.status, 200);
  assert.equal(missRes.headers.get('x-cache'), 'MISS');
  assert.ok(Array.isArray(missRes.body.doctors));

  const ttlTimestamp = cache.getTtl(DOCTORS_CACHE_KEY);
  assert.ok(ttlTimestamp, 'Cache entry has TTL timestamp');
  const remainingSeconds = (ttlTimestamp - Date.now()) / 1000;
  assert.ok(remainingSeconds > 50 && remainingSeconds <= 61, 'TTL is 60 seconds');

  // 2nd GET -> HIT without calling Doctor.find
  const originalFind = Doctor.find;
  let dbQueryCount = 0;
  Doctor.find = (...args) => {
    dbQueryCount += 1;
    return originalFind.apply(Doctor, args);
  };

  try {
    const hitRes = await apiRequest('/doctors');
    assert.equal(hitRes.status, 200);
    assert.equal(hitRes.headers.get('x-cache'), 'HIT');
    assert.equal(dbQueryCount, 0, 'Cache HIT must not query MongoDB');
    assert.deepEqual(hitRes.body.doctors, missRes.body.doctors);
  } finally {
    Doctor.find = originalFind;
  }

  // PATCH /doctors/:id invalidates cache and next GET returns MISS with updated fee
  const updatedFee = 625;
  const patchRes = await apiRequest(`/doctors/${availableDoctor._id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ consultationFee: updatedFee }),
  });
  assert.equal(patchRes.status, 200);
  assert.equal(cache.get(DOCTORS_CACHE_KEY), undefined, 'Cache invalidated on PATCH');

  const afterPatchGet = await apiRequest('/doctors');
  assert.equal(afterPatchGet.status, 200);
  assert.equal(afterPatchGet.headers.get('x-cache'), 'MISS');
  const updatedDoc = afterPatchGet.body.doctors.find(
    (d) => String(d._id) === String(availableDoctor._id)
  );
  assert.equal(updatedDoc.consultationFee, updatedFee);

  // Cache errors never break GET /doctors
  const originalCacheGet = cache.get.bind(cache);
  cache.get = () => {
    throw new Error('Simulated cache read failure');
  };
  try {
    const fallbackRes = await apiRequest('/doctors');
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.headers.get('x-cache'), 'MISS');
  } finally {
    cache.get = originalCacheGet;
  }
});

test('17. EventEmitter emits appointment-booked only after save, responds without waiting 2s, and catches listener errors', async () => {
  assert.ok(appointmentEvents instanceof EventEmitter);
  assert.equal(REMINDER_DELAY_MS, 2000);
  assert.equal(appointmentEvents.listenerCount('appointment-booked'), 1);

  // Requiring reminderListener again must not register duplicate listeners
  delete require.cache[require.resolve('../listeners/reminderListener')];
  require('../listeners/reminderListener');
  assert.equal(appointmentEvents.listenerCount('appointment-booked'), 1);

  const emittedPayloads = [];
  const spyListener = (payload) => {
    emittedPayloads.push(payload);
  };
  appointmentEvents.on('appointment-booked', spyListener);

  try {
    // Failed booking (past date) must NOT emit event
    const failedRes = await apiRequest('/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        doctorId: availableDoctor._id.toString(),
        date: getPastDateString(1),
        timeSlot: '09:00',
        visitType: 'in-person',
      }),
    });
    assert.equal(failedRes.status, 400);
    assert.equal(emittedPayloads.length, 0);

    // Valid booking emits event with all 4 details and returns 201 well under 2000ms
    const bookingDate = getFutureDateString(14);
    const startMs = Date.now();
    const bookRes = await apiRequest('/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${patientToken}`,
      },
      body: JSON.stringify({
        doctorId: availableDoctor._id.toString(),
        date: bookingDate,
        timeSlot: '12:00',
        visitType: 'video',
      }),
    });
    const elapsedMs = Date.now() - startMs;

    assert.equal(bookRes.status, 201);
    assert.ok(
      elapsedMs < 1500,
      `API must respond immediately without waiting 2s (took ${elapsedMs}ms)`
    );
    assert.equal(emittedPayloads.length, 1);
    assert.deepEqual(emittedPayloads[0], {
      appointmentNo: bookRes.body.appointmentNo,
      doctorName: availableDoctor.name,
      date: bookingDate,
      timeSlot: '12:00',
    });
  } finally {
    appointmentEvents.removeListener('appointment-booked', spyListener);
  }

  // Listener catches async errors cleanly without throwing an unhandled rejection
  await assert.doesNotReject(() =>
    handleAppointmentBooked(
      {
        appointmentNo: 'MS-ERR-TEST',
        doctorName: 'Dr. Error Test',
        date: '2026-12-20',
        timeSlot: '09:00',
      },
      async () => {
        throw new Error('Simulated SMS gateway failure');
      }
    )
  );
});

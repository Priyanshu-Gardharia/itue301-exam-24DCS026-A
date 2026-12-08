const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Doctor = require('../models/Doctor');
const User = require('../models/User');

dotenv.config();

const DEFAULT_SEED_PASSWORD = process.env.SEED_PASSWORD || 'MediSlot@123';

const SEED_BASE_USERS = [
  {
    name: 'Asha Patient',
    email: 'patient@medislot.local',
    phone: '9876543210',
    role: 'patient',
  },
  {
    name: 'Clinic Admin',
    email: 'admin@medislot.local',
    phone: '9876543212',
    role: 'admin',
  },
];

const SEED_DOCTORS = [
  {
    name: 'Dr. Ananya Sharma',
    specialization: 'General Medicine',
    consultationFee: 500,
    isAvailable: true,
    email: 'ananya@medislot.local',
    phone: '9876543211',
  },
  {
    name: 'Dr. Vikram Patel',
    specialization: 'Dermatology',
    consultationFee: 700,
    isAvailable: true,
    email: 'vikram@medislot.local',
    phone: '9876543213',
  },
  {
    name: 'Dr. Neha Kulkarni',
    specialization: 'Pediatrics',
    consultationFee: 650,
    isAvailable: true,
    email: 'neha@medislot.local',
    phone: '9876543214',
  },
  {
    name: 'Dr. Rohan Mehta',
    specialization: 'Orthopedics',
    consultationFee: 800,
    isAvailable: false,
    email: 'rohan@medislot.local',
    phone: '9876543215',
  },
];

function deriveDoctorEmail(doctor) {
  if (doctor.email) {
    return String(doctor.email).trim().toLowerCase();
  }
  const cleaned = String(doctor.name || '')
    .replace(/^dr\.?\s+/i, '')
    .trim()
    .toLowerCase();
  const firstToken = cleaned.split(/\s+/)[0]?.replace(/[^a-z0-9]/g, '') || 'doctor';
  return `${firstToken}@medislot.local`;
}

async function ensureBaseUsers(baseUsers, hashedPassword) {
  const provisioned = [];

  for (const account of baseUsers) {
    const email = String(account.email).trim().toLowerCase();
    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({
        name: account.name,
        email,
        password: hashedPassword,
        phone: account.phone,
        role: account.role,
        doctorId: null,
      });
    } else if (!user.role) {
      user.role = account.role;
      await user.save();
    }

    provisioned.push({ role: user.role, email: user.email });
  }

  return provisioned;
}

async function ensureDoctorAndAccount(doctorData, hashedPassword, usedEmails, index) {
  const savedDoctor = await Doctor.findOneAndUpdate(
    { name: doctorData.name, specialization: doctorData.specialization },
    {
      name: doctorData.name,
      specialization: doctorData.specialization,
      consultationFee: doctorData.consultationFee,
      isAvailable: doctorData.isAvailable,
    },
    { upsert: true, new: true, runValidators: true }
  );

  let targetEmail = deriveDoctorEmail(doctorData);
  if (usedEmails.has(targetEmail)) {
    const slug = String(doctorData.name || `doctor-${index}`)
      .replace(/^dr\.?\s+/i, '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '.');
    targetEmail = `${slug}@medislot.local`;
  }
  usedEmails.add(targetEmail);

  let doctorUser = await User.findOne({
    $or: [{ doctorId: savedDoctor._id }, { email: targetEmail }],
  });

  // Safely migrate legacy single doctor@medislot.local account if matching Dr. Ananya Sharma
  if (!doctorUser && targetEmail === 'ananya@medislot.local') {
    doctorUser = await User.findOne({
      email: 'doctor@medislot.local',
      role: 'doctor',
    });
  }

  if (!doctorUser) {
    doctorUser = await User.create({
      name: savedDoctor.name,
      email: targetEmail,
      password: hashedPassword,
      phone: doctorData.phone || `98765432${String(20 + index).slice(-2)}`,
      role: 'doctor',
      doctorId: savedDoctor._id,
    });
  } else {
    doctorUser.email = targetEmail;
    doctorUser.role = 'doctor';
    doctorUser.doctorId = savedDoctor._id;
    if (!doctorUser.name) {
      doctorUser.name = savedDoctor.name;
    }
    if (!doctorUser.phone) {
      doctorUser.phone = doctorData.phone || `98765432${String(20 + index).slice(-2)}`;
    }
    if (process.env.SEED_PASSWORD) {
      doctorUser.password = hashedPassword;
    }
    await doctorUser.save();
  }

  return {
    doctor: savedDoctor,
    account: {
      role: doctorUser.role,
      email: doctorUser.email,
      doctorId: savedDoctor._id.toString(),
    },
  };
}

/**
 * Idempotently seeds base patient/admin accounts and provisions a linked login account
 * for every doctor record in the seed dataset.
 */
async function seedDatabase(options = {}) {
  const {
    mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/medislot',
    doctors = SEED_DOCTORS,
    baseUsers = SEED_BASE_USERS,
    password = DEFAULT_SEED_PASSWORD,
    manageConnection = true,
  } = options;

  if (manageConnection) {
    await connectDB(mongoUri);
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const provisionedBaseUsers = await ensureBaseUsers(baseUsers, hashedPassword);

    const usedEmails = new Set();
    const provisionedDoctors = [];

    for (let i = 0; i < doctors.length; i += 1) {
      const result = await ensureDoctorAndAccount(
        doctors[i],
        hashedPassword,
        usedEmails,
        i
      );
      provisionedDoctors.push(result);
    }

    return {
      baseUsers: provisionedBaseUsers,
      doctors: provisionedDoctors,
    };
  } finally {
    if (manageConnection) {
      await mongoose.disconnect();
    }
  }
}

if (require.main === module) {
  seedDatabase()
    .then((summary) => {
      console.log('Seeded MediSlot accounts and doctor links:');
      for (const account of summary.baseUsers) {
        console.log(`  - ${account.role}: ${account.email}`);
      }
      for (const entry of summary.doctors) {
        console.log(
          `  - ${entry.account.role}: ${entry.account.email} -> Doctor(${entry.doctor.name}, id=${entry.account.doctorId})`
        );
      }
      console.log(`  - Password for newly seeded accounts: ${DEFAULT_SEED_PASSWORD}`);
    })
    .catch((err) => {
      console.error('Seed failed:', err.message);
      process.exitCode = 1;
    });
}

module.exports = {
  seedDatabase,
  SEED_BASE_USERS,
  SEED_DOCTORS,
  deriveDoctorEmail,
};

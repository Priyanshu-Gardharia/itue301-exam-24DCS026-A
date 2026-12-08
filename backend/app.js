const cors = require('cors');
const express = require('express');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const requestLogger = require('./middleware/requestLogger');
const appointmentRoutes = require('./routes/appointmentRoutes');
const authRoutes = require('./routes/authRoutes');
const doctorRoutes = require('./routes/doctorRoutes');

const app = express();

// 1. Request logger
app.use(requestLogger);

// 2. CORS and JSON body parsing
app.use(cors());
app.use(express.json());

// 3. API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/doctors', doctorRoutes);
app.use('/api/v1/appointments', appointmentRoutes);

// 4. 404 handler
app.use(notFoundHandler);

// 5. Centralized global error handler
app.use(errorHandler);

module.exports = app;

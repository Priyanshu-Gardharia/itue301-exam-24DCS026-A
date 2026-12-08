const dotenv = require('dotenv');
const app = require('./app');
const connectDB = require('./config/db');
require('./listeners/reminderListener');

dotenv.config();

const PORT = process.env.PORT || 5000;

async function startServer() {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is required.');
  }

  await connectDB(process.env.MONGO_URI);
  console.log('Connected to MongoDB.');

  app.listen(PORT, () => {
    console.log(`MediSlot API server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

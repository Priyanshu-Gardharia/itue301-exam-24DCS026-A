const mongoose = require('mongoose');

/**
 * Connects Mongoose to MongoDB using MONGO_URI.
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI environment variable is not defined.');
  }

  await mongoose.connect(uri);
  return mongoose.connection;
}

module.exports = connectDB;

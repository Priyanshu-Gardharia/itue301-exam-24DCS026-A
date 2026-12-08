const NodeCache = require('node-cache');

const DOCTORS_CACHE_KEY = 'doctors:all';
const DOCTORS_CACHE_TTL_SECONDS = 60;

/**
 * Shared in-memory cache instance with a 60-second default TTL.
 */
const cache = new NodeCache({ stdTTL: DOCTORS_CACHE_TTL_SECONDS });

module.exports = {
  cache,
  DOCTORS_CACHE_KEY,
  DOCTORS_CACHE_TTL_SECONDS,
};

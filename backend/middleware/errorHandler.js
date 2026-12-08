/**
 * Catch-all middleware for unknown routes returning HTTP 404.
 */
function notFoundHandler(req, res) {
  return res.status(404).json({
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized global error handler returning structured JSON errors.
 */
function errorHandler(err, _req, res, _next) {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      message: 'Malformed JSON in request body.',
    });
  }

  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors || {}).map((item) => item.message);
    return res.status(400).json({
      message: errors[0] || 'Validation failed.',
      errors,
    });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({
      message: `Invalid ${err.path || 'resource'} ID format.`,
    });
  }

  if (err.code === 11000) {
    const duplicateField = Object.keys(err.keyValue || {})[0];
    const message = duplicateField
      ? `${duplicateField} already exists.`
      : 'Duplicate value violates unique constraint.';
    return res.status(409).json({ message });
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      message: 'Invalid or expired authentication token.',
    });
  }

  const statusCode = err.statusCode || 500;
  const isServerError = statusCode >= 500;
  const message =
    isServerError && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : isServerError
        ? 'Internal server error.'
        : err.message || 'Request failed.';

  return res.status(statusCode).json({ message });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

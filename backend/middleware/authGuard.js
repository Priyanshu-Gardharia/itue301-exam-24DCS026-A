const jwt = require('jsonwebtoken');

/**
 * Verifies the Bearer JWT and attaches { id, role } to req.user.
 */
function authGuard(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      message: 'Authentication required. Please provide a valid Bearer token.',
    });
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return res.status(401).json({
      message: 'Authentication token is missing.',
    });
  }

  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({
        message: 'Server authentication configuration error.',
      });
    }

    const decoded = jwt.verify(token, secret);
    if (!decoded?.id || !decoded?.role) {
      return res.status(401).json({
        message: 'Invalid authentication token payload.',
      });
    }

    req.user = {
      id: String(decoded.id),
      role: decoded.role,
      ...(decoded.doctorId ? { doctorId: String(decoded.doctorId) } : {}),
    };

    return next();
  } catch {
    return res.status(401).json({
      message: 'Invalid or expired authentication token.',
    });
  }
}

module.exports = authGuard;

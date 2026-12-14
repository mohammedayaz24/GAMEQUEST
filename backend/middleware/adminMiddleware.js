const { safeTokenCompare } = require('./playerSessionMiddleware');

function isValidAdminSecret(provided) {
  const rawExpected = process.env.ADMIN_SECRET;
  if (!rawExpected || typeof provided !== 'string') return false;
  const expected = String(rawExpected).trim();
  const cleanProvided = provided.trim();
  if (!expected || !cleanProvided) return false;
  return safeTokenCompare(cleanProvided, expected);
}

/**
 * Protects admin endpoints using ADMIN_SECRET from backend environment variables.
 */
function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_SECRET?.trim();
  const provided = req.headers['x-admin-secret'];

  if (!expected) {
    return res.status(500).json({ message: 'Admin secret is not configured on the server.' });
  }
  if (!isValidAdminSecret(provided)) {
    return res.status(401).json({ message: 'Invalid admin secret key.' });
  }

  return next();
}

module.exports = { requireAdmin, isValidAdminSecret };

const { safeTokenCompare } = require('./playerSessionMiddleware');

/**
 * Protects admin endpoints using ADMIN_SECRET from backend environment variables.
 */
function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_SECRET;
  const provided = req.headers['x-admin-secret'];

  if (!expected) {
    return res.status(500).json({ message: 'Admin secret is not configured on the server.' });
  }
  if (!provided || !safeTokenCompare(String(provided), String(expected))) {
    return res.status(401).json({ message: 'Invalid admin secret key.' });
  }

  return next();
}

module.exports = { requireAdmin };

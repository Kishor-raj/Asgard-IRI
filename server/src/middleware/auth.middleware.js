const crypto = require('crypto');
const pool = require('../config/db');
const { verifyToken } = require('../utils/token');

const authenticate = async (req, res, next) => {
  let userId = null;
  let jwtToken = null;

  // 1. Check Authorization header: Bearer <token>
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const rawToken = authHeader.substring(7).trim();
    const decoded = verifyToken(rawToken);
    if (decoded?.userId) {
      userId = decoded.userId;
      jwtToken = rawToken;
    }
  }

  // 2. Check active express-session if no Bearer token
  if (!userId && req.session?.userId) {
    userId = req.session.userId;
  }

  // 3. Check token cookie if present in request headers
  if (!userId && req.headers.cookie) {
    const rawCookies = req.headers.cookie.split(';');
    for (const cookie of rawCookies) {
      const [k, ...v] = cookie.trim().split('=');
      if (k === 'token') {
        const cookieToken = decodeURIComponent(v.join('=').trim());
        const decoded = verifyToken(cookieToken);
        if (decoded?.userId) {
          userId = decoded.userId;
          jwtToken = cookieToken;
          break;
        }
      }
    }
  }

  if (!userId) {
    return res.status(401).json({ success: false, error: 'Not authenticated.' });
  }

  try {
    // If authenticating via JWT, verify the token has not been revoked in sessions
    if (jwtToken) {
      const tokenHash = crypto.createHash('sha256').update(jwtToken).digest('hex');
      const { rows: sessRows } = await pool.query(
        'SELECT id FROM sessions WHERE user_id = $1 AND token_hash = $2 AND expires_at > NOW()',
        [userId, tokenHash]
      );
      if (sessRows.length === 0) {
        return res.status(401).json({ success: false, error: 'Session revoked or expired.' });
      }
    }

    const { rows } = await pool.query(
      'SELECT id, email, full_name, role, status, affiliation FROM users WHERE id = $1',
      [userId]
    );
    if (!rows.length) {
      return res.status(401).json({ success: false, error: 'Session invalid.' });
    }

    if (rows[0].status !== 'active') {
      return res.status(403).json({ success: false, error: 'Account is not active.' });
    }

    req.user = rows[0]; // { id, email, full_name, role, status, affiliation }
    req.jwtToken = jwtToken;

    // Synchronize session if session store is active
    if (req.session) {
      req.session.userId = req.user.id;
      req.session.role = req.user.role;
    }

    next();
  } catch {
    res.status(500).json({ success: false, error: 'Server error during authentication.' });
  }
};

module.exports = { authenticate };


const jwt = require('jsonwebtoken');
const User = require('../models/User');

const getBearerToken = (req) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.split(' ')[1];
  }
  return null;
};

// Verifies the JWT, then loads the user from the database so that disabling an
// account or changing its role takes effect immediately instead of when the
// token expires. Returns the request user, or null if the token is not usable.
const resolveUser = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  if (!decoded || !decoded.id) return null;

  const user = await User.findById(decoded.id).select('name email role avatar isActive').lean();
  if (!user || !user.isActive) return null;

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role, // always the current role from the DB, never the token's copy
    avatar: user.avatar,
  };
};

const protect = async (req, res, next) => {
  const token = getBearerToken(req);

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    const user = await resolveUser(token);
    if (!user) {
      return res.status(401).json({ message: 'Not authorized, account unavailable' });
    }
    req.user = user;
    next();
  } catch (error) {
    console.log("Token Error:", error.message);
    return res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

// Only allow admins
const isAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    return res.status(403).json({ message: 'Not authorized as admin' });
  }
};

// Optional auth for routes that allow guests but need user info if logged in.
// An invalid token, or one for a disabled account, is treated as a guest.
const optionalAuth = async (req, res, next) => {
  const token = getBearerToken(req);
  if (token) {
    try {
      const user = await resolveUser(token);
      if (user) req.user = user;
    } catch (error) {
      console.log("Optional Token Error:", error.message);
    }
  }
  next();
};

module.exports = { protect, isAdmin, optionalAuth };

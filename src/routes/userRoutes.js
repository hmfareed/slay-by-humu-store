const express = require('express');
const multer = require('multer');
const { registerUser, loginUser, getMe, updateProfile, changePassword, uploadAvatar, getAllUsers, getUserById, toggleUserStatus, deleteUser } = require('../controllers/userController');
const { protect, isAdmin } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');

const router = express.Router();
const upload = multer({ dest: '/tmp/uploads/' });

// Per-IP limits to slow down password guessing and mass sign-ups. Kept generous
// because many customers on mobile networks share one public IP.
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many login attempts. Please try again in a few minutes.' });
const registerLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: 'Too many sign-up attempts. Please try again later.' });
const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many password change attempts. Please try again later.' });

router.post('/register', registerLimiter, registerUser);
router.post('/login', loginLimiter, loginUser);
router.get('/me', protect, getMe);
router.put('/me', protect, updateProfile);
router.put('/me/password', passwordLimiter, protect, changePassword);
router.put('/me/avatar', protect, upload.single('avatar'), uploadAvatar);

// Admin routes
router.get('/', protect, isAdmin, getAllUsers);
router.get('/:id', protect, isAdmin, getUserById);
router.put('/:id/status', protect, isAdmin, toggleUserStatus);
router.delete('/:id', protect, isAdmin, deleteUser);

module.exports = router;
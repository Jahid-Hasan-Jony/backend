const express = require('express');
const rateLimit = require('express-rate-limit');

const userController = require('../../controllers/users/user.controller');
const { protected, authorize } = require('../../middleware/auth.middleware');
const {
  validateUserProfileUpdate,
  validateSearchQuery,
  validateGetAllUsers,
  validateGetActivityLogs,
  validateGetUserStats,
  validateUuidParam,
  validateUserUpdate,
  sanitizeUserInput,
  handleValidationErrors,
} = require('../../validators/user.validators');

const router = express.Router();

// Rate limiting for user endpoints
const userLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: 'Too many requests',
    message: 'Please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const searchLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // Limit each IP to 20 search requests per minute
  message: {
    success: false,
    error: 'Too many search requests',
    message: 'Please slow down your search requests',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiting to all user routes
router.use(userLimiter);


// Health check for user service
/**
 * @route   GET /api/users/health
 * @desc    User service health check
 * @access  Public
 */
router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'User service is healthy',
    timestamp: new Date().toISOString(),
    service: 'user-management',
  });
});

module.exports = router;
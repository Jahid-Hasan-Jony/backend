const express = require('express');

const { authLimiter, generalLimiter } = require('../../utils/limiter.utils');
const controller = require('../../controllers/auth/auth.controller');
const { protected } = require('../../middleware/auth.middleware');

const {
  validateLogin,
  validateRegister,
  validateTokenRefresh,
  validatePasswordReset,
  validatePasswordChange,
  validateEmailVerification,
  validatePasswordResetRequest,
} = require('../../validators/auth.validators');
const router = express.Router();

// Public authentication routes (no authentication required)
/**
 * @route   POST /api/auth/register
 * @desc    Register a new private user
 * @access  Public
 */
router.post('/register', authLimiter, validateRegister, controller.register);





/**
 * @route   POST /api/auth/login
 * @desc    Login user
 * @access  Public
 */
router.post('/login', authLimiter, validateLogin, controller.login);

/**
 * @route   POST /api/auth/refresh
 * @desc    Refresh access token
 * @access  Public
 */
router.post(
  '/refresh',
  generalLimiter,
  validateTokenRefresh,
  controller.refreshToken
);

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request password reset
 * @access  Public
 */
router.post(
  '/forgot-password',
  authLimiter,
  validatePasswordResetRequest,
  controller.requestPasswordReset
);

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password with token
 * @access  Public
 */
router.post(
  '/reset-password',
  authLimiter,
  validatePasswordReset,
  controller.resetPassword
);

/**
 * @route   POST /api/auth/verify-email
 * @desc    Verify email address
 * @access  Public
 */
router.post(
  '/verify-email',
  generalLimiter,
  validateEmailVerification,
  controller.verifyEmail
);

/**
 * @route   POST /api/auth/check-email
 * @desc    Check if email is available
 * @access  Public
 */
router.post('/check-email', generalLimiter, controller.checkEmailAvailability);

// protecteded authentication routes (require authentication)
/**
 * @route   POST /api/auth/logout
 * @desc    Logout user
 * @access  Private
 */
router.post('/logout', protected, controller.logout);

/**
 * @route   GET /api/auth/profile
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/profile', protected, controller.getProfile);

/**
 * @route   GET /api/auth/status
 * @desc    Get authentication status
 * @access  Private
 */
router.get('/status', protected, controller.getAuthStatus);

/**
 * @route   POST /api/auth/change-password
 * @desc    Change password (protectedd user)
 * @access  Private
 */
router.post(
  '/change-password',
  protected,
  validatePasswordChange,
  controller.changePassword
);

/**
 * @route   POST /api/auth/resend-verification
 * @desc    Resend email verification
 * @access  Private
 */
router.post(
  '/resend-verification',
  protected,
  controller.resendEmailVerification
);

module.exports = router;
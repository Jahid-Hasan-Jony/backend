const { body, validationResult } = require('express-validator');
const { validatePasswordStrength } = require('../utils/password.utils');

/**
 * Validation middleware to check for validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Please check your input and try again',
      details: errors.array().map((error) => ({
        field: error.path,
        message: error.msg,
        value: error.value,
      })),
    });
  }

  next();
};

/**
 * Email validation
 */
const validateEmail = body('email')
  .isEmail()
  .withMessage('Please provide a valid email address')
  .normalizeEmail()
  .isLength({ max: 255 })
  .withMessage('Email address is too long');

/**
 * Password validation for registration
 */
const validatePassword = body('password').custom((value) => {
  const validation = validatePasswordStrength(value);
  if (!validation.isValid) {
    throw new Error(validation.errors.join(', '));
  }
  return true;
});

/**
 * Password validation for login (less strict)
 */
const validateLoginPassword = body('password')
  .notEmpty()
  .withMessage('Password is required')
  .isLength({ min: 1, max: 128 })
  .withMessage('Password must be between 1 and 128 characters');

/**
 * Name validation
 */
const validateFirstName = body('firstName')
  .trim()
  .isLength({ min: 1, max: 50 })
  .withMessage('First name must be between 1 and 50 characters')
  .matches(/^[a-zA-Z\s-']+$/)
  .withMessage(
    'First name can only contain letters, spaces, hyphens, and apostrophes'
  );

const validateLastName = body('lastName')
  .trim()
  .isLength({ min: 1, max: 50 })
  .withMessage('Last name must be between 1 and 50 characters')
  .matches(/^[a-zA-Z\s-']+$/)
  .withMessage(
    'Last name can only contain letters, spaces, hyphens, and apostrophes'
  );

/**
 * Phone validation (optional)
 */
const validatePhone = body('phone')
  .optional()
  .isMobilePhone('any')
  .withMessage('Please provide a valid phone number');

/**
 * Role validation
 */
const validateRole = body('role')
  .optional()
  .isIn(['PRIVATE_USER', 'COMPANY_ADMIN', 'COMPANY_EMPLOYEE', 'LICENSE_USER'])
  .withMessage('Invalid role specified');

/**
 * Company ID validation
 */
const validateCompanyId = body('companyId')
  .optional()
  .isUUID()
  .withMessage('Company ID must be a valid UUID');

/**
 * Token validation
 */
const validateToken = body('token')
  .notEmpty()
  .withMessage('Token is required')
  .isLength({ min: 1, max: 500 })
  .withMessage('Invalid token format');

/**
 * Refresh token validation
 */
const validateRefreshToken = body('refreshToken')
  .notEmpty()
  .withMessage('Refresh token is required')
  .isJWT()
  .withMessage('Invalid refresh token format');

/**
 * Reset token validation
 */
const validateResetToken = body('resetToken')
  .notEmpty()
  .withMessage('Reset token is required')
  .isLength({ min: 64, max: 64 })
  .withMessage('Invalid reset token format');

/**
 * Validation rules for user registration
 */
const validateRegister = [
  validateEmail,
  validatePassword,
  validateFirstName,
  validateLastName,
  validatePhone,
  validateRole,
  validateCompanyId,
  handleValidationErrors,
];

/**
 * Validation rules for user login
 */
const validateLogin = [
  validateEmail,
  validateLoginPassword,
  handleValidationErrors,
];

/**
 * Validation rules for token refresh
 */
const validateTokenRefresh = [validateRefreshToken, handleValidationErrors];

/**
 * Validation rules for password reset request
 */
const validatePasswordResetRequest = [validateEmail, handleValidationErrors];

/**
 * Validation rules for password reset
 */
const validatePasswordReset = [
  validateEmail,
  validateResetToken,
  validatePassword,
  handleValidationErrors,
];

/**
 * Validation rules for password change
 */
const validatePasswordChange = [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword').custom((value) => {
    const validation = validatePasswordStrength(value);
    if (!validation.isValid) {
      throw new Error(validation.errors.join(', '));
    }
    return true;
  }),
  handleValidationErrors,
];

/**
 * Validation rules for email verification
 */
const validateEmailVerification = [validateToken, handleValidationErrors];

/**
 * Company registration validation
 */
const validateCompanyRegister = [
  validateEmail,
  validatePassword,
  validateFirstName,
  validateLastName,
  validatePhone,
  body('companyName')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Company name must be between 1 and 100 characters'),
  body('industry')
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage('Industry must be less than 50 characters'),
  body('companySize')
    .optional()
    .isIn(['1-10', '11-50', '51-100', '101-500', '500+'])
    .withMessage('Invalid company size'),
  handleValidationErrors,
];

/**
 * License user registration validation
 */
const validateLicenseUserRegister = [
  validateEmail,
  validatePassword,
  validateFirstName,
  validateLastName,
  validatePhone,
  body('licenseName')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('License name must be between 1 and 100 characters'),
  body('maxStudents')
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage('Max students must be between 1 and 10000'),
  body('maxCourses')
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage('Max courses must be between 1 and 1000'),
  handleValidationErrors,
];

module.exports = {
  validateRegister,
  validateLogin,
  validateTokenRefresh,
  validatePasswordResetRequest,
  validatePasswordReset,
  validatePasswordChange,
  validateEmailVerification,
  validateCompanyRegister,
  validateLicenseUserRegister,
  handleValidationErrors,
};
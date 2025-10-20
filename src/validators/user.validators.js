const { body, param, query, validationResult } = require('express-validator');

/**
 * Validation middleware to check for validation errors
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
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
 * UUID parameter validation
 */
const validateUuidParam = param('id')
  .isUUID()
  .withMessage('Invalid user ID format');

/**
 * User profile update validation
 */
const validateUserUpdate = [
  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name must be between 1 and 50 characters')
    .matches(/^[a-zA-Z\s-']+$/)
    .withMessage(
      'First name can only contain letters, spaces, hyphens, and apostrophes'
    ),

  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name must be between 1 and 50 characters')
    .matches(/^[a-zA-Z\s-']+$/)
    .withMessage(
      'Last name can only contain letters, spaces, hyphens, and apostrophes'
    ),

  body('phone')
    .optional()
    .isMobilePhone('any')
    .withMessage('Please provide a valid phone number'),

  body('avatar').optional().isURL().withMessage('Avatar must be a valid URL'),

  // Admin-only fields
  body('role')
    .optional()
    .isIn([
      'PRIVATE_USER',
      'COMPANY_ADMIN',
      'COMPANY_EMPLOYEE',
      'LICENSE_USER',
      'PLATFORM_ADMIN',
    ])
    .withMessage('Invalid role specified'),

  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean value'),

  body('emailVerified')
    .optional()
    .isBoolean()
    .withMessage('emailVerified must be a boolean value'),

  body('companyId')
    .optional()
    .isUUID()
    .withMessage('Company ID must be a valid UUID'),

  handleValidationErrors,
];

/**
 * Search query validation
 */
const validateSearchQuery = [
  query('q')
    .notEmpty()
    .withMessage('Search query is required')
    .isLength({ min: 2, max: 100 })
    .withMessage('Search query must be between 2 and 100 characters')
    .trim()
    .escape(),

  handleValidationErrors,
];

/**
 * Pagination validation
 */
const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),

  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),

  handleValidationErrors,
];

/**
 * User filters validation
 */
const validateUserFilters = [
  query('role')
    .optional()
    .isIn([
      'PRIVATE_USER',
      'COMPANY_ADMIN',
      'COMPANY_EMPLOYEE',
      'LICENSE_USER',
      'PLATFORM_ADMIN',
    ])
    .withMessage('Invalid role filter'),

  query('isActive')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('isActive filter must be true or false'),

  query('emailVerified')
    .optional()
    .isIn(['true', 'false'])
    .withMessage('emailVerified filter must be true or false'),

  query('companyId')
    .optional()
    .isUUID()
    .withMessage('Company ID must be a valid UUID'),

  query('search')
    .optional()
    .isLength({ min: 2, max: 100 })
    .withMessage('Search term must be between 2 and 100 characters')
    .trim()
    .escape(),

  query('sortBy')
    .optional()
    .isIn(['createdAt', 'updatedAt', 'firstName', 'lastName', 'email', 'role'])
    .withMessage('Invalid sort field'),

  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),

  handleValidationErrors,
];

/**
 * Activity logs filters validation
 */
const validateActivityFilters = [
  query('action')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('Action must be between 1 and 50 characters')
    .trim(),

  query('resource')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('Resource must be between 1 and 50 characters')
    .trim(),

  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be a valid ISO8601 date'),

  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be a valid ISO8601 date'),

  handleValidationErrors,
];

/**
 * Date range validation
 */
const validateDateRange = (req, res, next) => {
  const { startDate, endDate } = req.query;

  if (startDate && endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start >= end) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Start date must be before end date',
      });
    }

    // Check if date range is not too large (max 1 year)
    const oneYear = 365 * 24 * 60 * 60 * 1000;
    if (end - start > oneYear) {
      return res.status(400).json({
        success: false,
        error: 'Validation Error',
        message: 'Date range cannot exceed 1 year',
      });
    }
  }

  next();
};

/**
 * File upload validation (for avatar)
 */
const validateFileUpload = (req, res, next) => {
  if (req.file) {
    // Check file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (req.file.size > maxSize) {
      return res.status(413).json({
        success: false,
        error: 'Payload Too Large',
        message: 'File size cannot exceed 5MB',
      });
    }

    // Check file type
    const allowedMimeTypes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
    ];
    if (!allowedMimeTypes.includes(req.file.mimetype)) {
      return res.status(400).json({
        success: false,
        error: 'Bad Request',
        message: 'Only JPEG, PNG, and GIF images are allowed',
      });
    }
  }

  next();
};

/**
 * Sanitize user input
 */
const sanitizeUserInput = (req, res, next) => {
  if (req.body) {
    // Remove any undefined or null values
    Object.keys(req.body).forEach((key) => {
      if (req.body[key] === undefined || req.body[key] === null) {
        delete req.body[key];
      }
    });

    // Trim string values
    Object.keys(req.body).forEach((key) => {
      if (typeof req.body[key] === 'string') {
        req.body[key] = req.body[key].trim();
      }
    });
  }

  next();
};

/**
 * Combined validation for user profile update
 */
const validateUserProfileUpdate = [
  validateUuidParam,
  sanitizeUserInput,
  ...validateUserUpdate,
];

/**
 * Combined validation for getting all users
 */
const validateGetAllUsers = [...validateUserFilters, ...validatePagination];

/**
 * Combined validation for activity logs
 */
const validateGetActivityLogs = [
  validateUuidParam,
  ...validateActivityFilters,
  ...validatePagination,
  validateDateRange,
];

/**
 * Combined validation for user statistics
 */
const validateGetUserStats = [validateUuidParam, handleValidationErrors];

module.exports = {
  validateUuidParam,
  validateUserUpdate,
  validateUserProfileUpdate,
  validateSearchQuery,
  validatePagination,
  validateUserFilters,
  validateActivityFilters,
  validateDateRange,
  validateFileUpload,
  sanitizeUserInput,
  validateGetAllUsers,
  validateGetActivityLogs,
  validateGetUserStats,
  handleValidationErrors,
};
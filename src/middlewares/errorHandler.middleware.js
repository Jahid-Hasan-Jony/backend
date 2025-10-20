const config = require('../config');
const prisma = require('../utils/prisma.utils');

/**
 * Global error handling middleware
 * This should be the last middleware in the application
 */
const errorHandler = (error, req, res, next) => {
  console.error('Error occurred:', {
    message: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id,
    timestamp: new Date().toISOString(),
  });

  // Log error to activity log if user is authenticated
  if (req.user?.id) {
    logErrorActivity(req.user.id, error, req).catch(console.error);
  }

  // Handle specific error types
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Invalid input data',
      details: error.details || error.message,
    });
  }

  if (error.name === 'CastError') {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Invalid ID format',
    });
  }

  // Handle Prisma errors
  if (error.code) {
    return handlePrismaError(error, res);
  }

  // Handle JWT errors
  if (error.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid token',
    });
  }

  if (error.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Token expired',
    });
  }

  // Handle multer errors (file upload)
  if (error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'Payload Too Large',
      message: 'File size exceeds the maximum allowed limit',
    });
  }

  if (error.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Unexpected file field',
    });
  }

  // Handle custom application errors
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      error: error.name || 'Application Error',
      message: error.message,
    });
  }

  // Default to 500 server error
  res.status(500).json({
    error: 'Internal Server Error',
    message:
      config.server.env === 'production'
        ? 'Something went wrong. Please try again later.'
        : error.message,
    ...(config.server.env !== 'production' && { stack: error.stack }),
  });
};

/**
 * Handle Prisma-specific errors
 */
const handlePrismaError = (error, res) => {
  switch (error.code) {
    case 'P2000':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'The provided value is too long for the field',
      });

    case 'P2001':
      return res.status(404).json({
        error: 'Not Found',
        message: 'The record does not exist',
      });

    case 'P2002':
      return res.status(409).json({
        error: 'Conflict',
        message: `A record with this ${
          error.meta?.target?.join(', ') || 'field'
        } already exists`,
      });

    case 'P2003':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Foreign key constraint violation',
      });

    case 'P2004':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'A constraint failed on the database',
      });

    case 'P2005':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'The value provided is invalid for the field',
      });

    case 'P2006':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'The provided value is not valid',
      });

    case 'P2007':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Data validation error',
      });

    case 'P2008':
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to parse the query',
      });

    case 'P2009':
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to validate the query',
      });

    case 'P2010':
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Raw query failed',
      });

    case 'P2011':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Null constraint violation',
      });

    case 'P2012':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing a required value',
      });

    case 'P2013':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Missing the required argument',
      });

    case 'P2014':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'The change would violate a relation',
      });

    case 'P2015':
      return res.status(404).json({
        error: 'Not Found',
        message: 'A related record could not be found',
      });

    case 'P2016':
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Query interpretation error',
      });

    case 'P2017':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'The records for relation are not connected',
      });

    case 'P2018':
      return res.status(404).json({
        error: 'Not Found',
        message: 'The required connected records were not found',
      });

    case 'P2019':
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Input error',
      });

    case 'P2020':
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Value out of range for the type',
      });

    case 'P2021':
      return res.status(404).json({
        error: 'Not Found',
        message: 'The table does not exist in the current database',
      });

    case 'P2022':
      return res.status(404).json({
        error: 'Not Found',
        message: 'The column does not exist in the current database',
      });

    case 'P2025':
      return res.status(404).json({
        error: 'Not Found',
        message: 'Record not found',
      });

    default:
      return res.status(500).json({
        error: 'Database Error',
        message: 'An unexpected database error occurred',
      });
  }
};

/**
 * Log error activity to the database
 */
const logErrorActivity = async (userId, error, req) => {
  try {
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'ERROR',
        resource: 'SYSTEM',
        details: {
          error: error.message,
          code: error.code,
          name: error.name,
          url: req.url,
          method: req.method,
          statusCode: error.statusCode,
        },
        ipAddress: req.ip,
        userAgent: req.get('User-Agent'),
      },
    });
  } catch (logError) {
    console.error('Failed to log error activity:', logError);
  }
};

/**
 * Async error wrapper for route handlers
 * Catches async errors and passes them to the error handler
 */
const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Create custom application error
 */
class AppError extends Error {
  constructor(message, statusCode = 500, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    this.name = this.constructor.name;
    Error.captureStackTrace(this, this.constructor);
  }
}

/** 404 Not Found handler
 */
const notFound = (req, res, next) => {
  res.status(404).json({
    error: 'Hi Hacker 👋',
    message: `Your requested route ${req.originalUrl} does not exist.`,
  });
};

module.exports = {
  errorHandler,
  handlePrismaError,
  asyncHandler,
  AppError,
  notFound,
};
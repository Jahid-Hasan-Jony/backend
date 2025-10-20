const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const prisma = require('../utils/prisma.utils');

// JWT Authentication middleware
const protected = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token is required',
      });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Access token is required',
      });
    }

    // Verify the token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Find the user in the database
    const user = await prisma.user.findUnique({
      where: {
        id: decoded.userId,
        isActive: true,
      },
      include: {
        company: true,
        license: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid token - user not found or inactive',
      });
    }

    // Check if refresh token matches (for additional security)
    if (user.refreshToken && decoded.tokenType === 'refresh') {
      const refreshTokenValid = await bcrypt.compare(token, user.refreshToken);
      if (!refreshTokenValid) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Invalid refresh token',
        });
      }
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // Attach user to request
    req.user = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      companyId: user.companyId,
      company: user.company,
      license: user.license,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
    };

    next();
  } catch (error) {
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

    console.error('Authentication error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Authentication failed',
    });
  }
};

// Role-based authorization middleware
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authentication required',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Access denied. Required roles: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
};

// Company ownership verification middleware
const verifyCompanyOwnership = async (req, res, next) => {
  try {
    const { companyId } = req.params;

    if (!companyId) {
      return res.status(400).json({
        error: 'Bad Request',
        message: 'Company ID is required',
      });
    }

    // Platform admin can access any company
    if (req.user.role === 'PLATFORM_ADMIN') {
      return next();
    }

    // Company admin must own the company
    if (req.user.role === 'COMPANY_ADMIN') {
      const company = await prisma.company.findUnique({
        where: { id: companyId },
      });

      if (!company || company.adminId !== req.user.id) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You can only access your own company data',
        });
      }

      return next();
    }

    // Company employees can only access their own company
    if (req.user.role === 'COMPANY_EMPLOYEE') {
      if (req.user.companyId !== companyId) {
        return res.status(403).json({
          error: 'Forbidden',
          message: 'You can only access your company data',
        });
      }

      return next();
    }

    return res.status(403).json({
      error: 'Forbidden',
      message: 'Access denied',
    });
  } catch (error) {
    console.error('Company ownership verification error:', error);
    return res.status(500).json({
      error: 'Internal Server Error',
      message: 'Failed to verify company ownership',
    });
  }
};

// Resource ownership verification middleware
const verifyResourceOwnership = (resourceType) => {
  return async (req, res, next) => {
    try {
      const resourceId =
        req.params.id || req.params.courseId || req.params.certificateId;

      if (!resourceId) {
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Resource ID is required',
        });
      }

      // Platform admin can access any resource
      if (req.user.role === 'PLATFORM_ADMIN') {
        return next();
      }

      let resource;
      switch (resourceType) {
        case 'course':
          resource = await prisma.course.findUnique({
            where: { id: resourceId },
            include: { creator: true, licenseCreator: true },
          });

          if (!resource) {
            return res.status(404).json({
              error: 'Not Found',
              message: 'Course not found',
            });
          }

          // Course creator or license creator can access
          if (
            resource.creatorId === req.user.id ||
            resource.licenseCreatorId === req.user.id
          ) {
            return next();
          }

          // Public courses can be accessed by anyone
          if (resource.isPublic) {
            return next();
          }

          break;

        case 'certificate':
          resource = await prisma.certificate.findUnique({
            where: { id: resourceId },
            include: { user: true, course: true },
          });

          if (!resource) {
            return res.status(404).json({
              error: 'Not Found',
              message: 'Certificate not found',
            });
          }

          // User can access their own certificates
          if (resource.userId === req.user.id) {
            return next();
          }

          // Course creator can access certificates for their courses
          if (resource.course.creatorId === req.user.id) {
            return next();
          }

          break;

        default:
          return res.status(400).json({
            error: 'Bad Request',
            message: 'Invalid resource type',
          });
      }

      return res.status(403).json({
        error: 'Forbidden',
        message: 'You can only access your own resources',
      });
    } catch (error) {
      console.error('Resource ownership verification error:', error);
      return res.status(500).json({
        error: 'Internal Server Error',
        message: 'Failed to verify resource ownership',
      });
    }
  };
};

// Optional authentication middleware (for public endpoints that can benefit from user context)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Continue without authentication
    }

    const token = authHeader.substring(7);
    if (!token) {
      return next(); // Continue without authentication
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await prisma.user.findUnique({
      where: {
        id: decoded.userId,
        isActive: true,
      },
      include: {
        company: true,
        license: true,
      },
    });

    if (user) {
      req.user = {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        companyId: user.companyId,
        company: user.company,
        license: user.license,
        isActive: user.isActive,
        emailVerified: user.emailVerified,
      };
    }

    next();
  } catch (error) {
    // Ignore authentication errors for optional auth
    next();
  }
};

module.exports = {
  protected,
  authorize,
  verifyCompanyOwnership,
  verifyResourceOwnership,
  optionalAuth,
};
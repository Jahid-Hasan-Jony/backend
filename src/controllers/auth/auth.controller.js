const authService = require('../../services/auth/auth.service');
const { asyncHandler } = require('../../middleware/errorHandler.middleware');
const prisma = require('../../utils/prisma.utils');

/**
 * ✅ Controller: Register a new private user
 */
const register = asyncHandler(async (req, res) => {
  const { email, password, firstName, lastName, phone, companyId } = req.body;

  const userData = {
    email,
    password,
    firstName,
    lastName,
    phone,
    role: 'PRIVATE_USER',
    companyId,
  };

  try {
    const result = await authService.registerUser(userData);

    if (!result.success) {
      // Expected business error (duplicate email, invalid company, etc.)
      return res.status(400).json({
        success: false,
        message: result.message,
      });
    }

    // Success
    return res.status(201).json({
      success: true,
      message: result.message,
      data: {
        user: result.user,
        tokens: result.tokens,
      },
    });
  } catch (error) {
    // Unexpected errors
    console.error('Register Error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal Server Error',
    });
  }
});

/**
 * ✅ Controller: Register a company and its admin user
 */
const registerCompany = asyncHandler(async (req, res) => {
  const {
    email,
    password,
    firstName,
    lastName,
    phone,
    companyName,
    industry,
    companySize,
    companyEmail,
    companyPhone,
  } = req.body;

  const companyData = {
    email,
    password,
    firstName,
    lastName,
    phone,
    companyName,
    industry,
    companySize,
    companyEmail: companyEmail || email,
    companyPhone: companyPhone || phone,
  };

  const result = await authService.registerCompany(companyData);

  if (!result.success) {
    // Expected business error (duplicate email, invalid company, etc.)
    return res.status(400).json({
      success: false,
      message: result.message,
    });
  }

  res.status(201).json({
    success: true,
    message: 'Company and admin user registered successfully',
    data: {
      user: result.user,
      company: result.company,
      tokens: result.tokens,
    },
  });
});

/**
 * ✅ Controller: Register a license user with license
 */
const registerLicenseUser = asyncHandler(async (req, res) => {
  const {
    email,
    password,
    firstName,
    lastName,
    phone,
    licenseName,
    maxStudents,
    maxCourses,
  } = req.body;

  const licenseData = {
    email,
    password,
    firstName,
    lastName,
    phone,
    licenseName,
    maxStudents,
    maxCourses,
  };

  const result = await authService.registerLicenseUser(licenseData);

  if (!result.success) {
    // Expected business error (duplicate email, invalid company, etc.)
    return res.status(400).json({
      success: false,
      message: result.message,
    });
  }

  res.status(201).json({
    success: true,
    message: 'License user registered successfully',
    data: {
      user: result.user,
      license: result.license,
      tokens: result.tokens,
    },
  });
});

/**
 * ✅ Controller: Login user
 */
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const ipAddress = req.ip;
  const userAgent = req.get('User-Agent');

  const result = await authService.loginUser(
    email,
    password,
    ipAddress,
    userAgent
  );

  if (!result.success) {
    // Expected business error (invalid credentials, inactive account, etc.)
    return res.status(400).json({
      success: false,
      message: result.message,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: {
      user: result.user,
      tokens: result.tokens,
    },
  });
});

/**
 * ✅ Controller: Refresh access token
 */
const refreshToken = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;

  const tokens = await authService.refreshAccessToken(refreshToken);

  res.status(200).json({
    success: true,
    message: 'Token refreshed successfully',
    data: {
      tokens,
    },
  });
});

/**
 * Controller: Logout user
 */
const logout = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const ipAddress = req.ip;
  const userAgent = req.get('User-Agent');

  await authService.logoutUser(userId, ipAddress, userAgent);

  res.status(200).json({
    success: true,
    message: 'Logout successful',
  });
});

/**
 * Controller: Get current user profile
 */
const getProfile = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Profile retrieved successfully',
    data: {
      user: req.user,
    },
  });
});

/**
 * Controller: Request password reset
 */
const requestPasswordReset = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const result = await authService.requestPasswordReset(email);

  res.status(200).json({
    success: true,
    ...result,
  });
});

/**
 * Controller: Reset password
 */
const resetPassword = asyncHandler(async (req, res) => {
  const { email, resetToken, password } = req.body;

  const result = await authService.resetPassword(email, resetToken, password);

  res.status(200).json({
    success: true,
    ...result,
  });
});

/**
 * Controller: Change password (authenticated user)
 */
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user.id;

  const result = await authService.changePassword(
    userId,
    currentPassword,
    newPassword
  );

  res.status(200).json({
    success: true,
    ...result,
  });
});

/**
 * Controller: Verify email address
 */
const verifyEmail = asyncHandler(async (req, res) => {
  const { token } = req.body;

  // TODO: Implement email verification logic
  // For now, just return success
  res.status(200).json({
    success: true,
    message: 'Email verification feature will be implemented',
  });
});

/**
 * Controller: Resend email verification
 */
const resendEmailVerification = asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // TODO: Implement resend email verification logic
  // For now, just return success
  res.status(200).json({
    success: true,
    message: 'Email verification resend feature will be implemented',
  });
});

/**
 * Controller: Check if email is available
 */
const checkEmailAvailability = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  res.status(200).json({
    success: true,
    data: {
      available: !existingUser,
      email,
    },
  });
});

/**
 * Controller: Get authentication status
 */
const getAuthStatus = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'User is authenticated',
    data: {
      authenticated: true,
      user: {
        id: req.user.id,
        email: req.user.email,
        role: req.user.role,
        isActive: req.user.isActive,
        emailVerified: req.user.emailVerified,
      },
    },
  });
});

module.exports = {
  register,
  registerCompany,
  registerLicenseUser,
  login,
  refreshToken,
  logout,
  getProfile,
  requestPasswordReset,
  resetPassword,
  changePassword,
  verifyEmail,
  resendEmailVerification,
  checkEmailAvailability,
  getAuthStatus,
};
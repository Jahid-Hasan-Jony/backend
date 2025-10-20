const jwt = require('jsonwebtoken');
const prisma = require('../../utils/prisma.utils');
const { hashPassword, comparePassword } = require('../../utils/password.utils');
const {
  generateTokenPair,
  generateResetToken,
} = require('../../utils/jwt.utils');

const { asyncHandler } = require('../../middleware/errorHandler.middleware');

/**
 * Register a new user
 * Returns a consistent object { success, message, user?, tokens? }
 */
const registerUser = async (userData) => {
  const {
    email,
    password,
    firstName,
    lastName,
    phone,
    role = 'PRIVATE_USER',
    companyId,
  } = userData;

  // 1. Check if user already exists
  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (existingUser) {
    return { success: false, message: 'User already exists with this email' };
  }

  // 2. Hash password securely
  const hashedPassword = await hashPassword(password);

  // 3. Validate company association for company employees
  if (role === 'COMPANY_EMPLOYEE' && companyId) {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company || !company.isActive) {
      return { success: false, message: 'Invalid or inactive company' };
    }
  }

  // 4. Create user
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      firstName,
      lastName,
      phone,
      role,
      companyId: role === 'COMPANY_EMPLOYEE' ? companyId : null,
      emailVerified: false,
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      emailVerified: true,
      createdAt: true,
    },
  });

  // 5. Generate tokens
  const tokens = generateTokenPair(user);

  // 6. Store hashed refresh token securely
  const hashedRefreshToken = await hashPassword(tokens.refreshToken);

  await prisma.user.update({
    where: { id: user.id },
    data: { refreshToken: hashedRefreshToken },
  });

  // 7. Log activity (optional but good for auditing)
  await prisma.activityLog.create({
    data: {
      userId: user.id,
      action: 'USER_REGISTERED',
      resource: 'USER',
      resourceId: user.id,
      details: { role: user.role },
    },
  });

  // 8. Return clean object
  return {
    success: true,
    message: 'User registered successfully!',
    user,
    tokens,
  };
};

/**
 * Register a company and its admin user
 */
const registerCompany = async (companyData) => {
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
  } = companyData;

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    return { success: false, message: 'User already exists with this email' };
  }

  // Hash password
  const hashedPassword = await hashPassword(password);

  // Create user and company in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create company admin user
    const user = await tx.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        phone,
        role: 'COMPANY_ADMIN',
        emailVerified: false,
      },
    });

    // Create company
    const company = await tx.company.create({
      data: {
        name: companyName,
        industry,
        size: companySize,
        email: companyEmail,
        phone: companyPhone,
        adminId: user.id,
        subscriptionEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days trial
      },
    });

    return { user, company };
  });

  // Generate tokens
  const tokens = generateTokenPair(result.user);

  // Store hashed refresh token
  const hashedRefreshToken = await hashPassword(tokens.refreshToken);

  await prisma.user.update({
    where: { id: result.user.id },
    data: { refreshToken: hashedRefreshToken },
  });

  // Log activity
  await prisma.activityLog.create({
    data: {
      userId: result.user.id,
      action: 'COMPANY_REGISTERED',
      resource: 'COMPANY',
      resourceId: result.company.id,
      details: { companyName: result.company.name },
    },
  });

  return {
    success: true,
    message: 'User registered successfully!',
    user: result.user,
    company: result.company,
    tokens,
  };
};

/**
 * Register a license user with license
 */
const registerLicenseUser = async (licenseData) => {
  const {
    email,
    password,
    firstName,
    lastName,
    phone,
    licenseName,
    maxStudents = 100,
    maxCourses = 10,
  } = licenseData;

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    return { success: false, message: 'User already exists with this email' };
  }

  // Hash password
  const hashedPassword = await hashPassword(password);

  // Create user and license in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create license user
    const user = await tx.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        phone,
        role: 'LICENSE_USER',
        emailVerified: false,
      },
    });

    // Create license
    const license = await tx.license.create({
      data: {
        name: licenseName,
        description: 'Standard license for course creation and management',
        maxStudents,
        maxCourses,
        allowedFeatures: [
          'course_creation',
          'student_management',
          'basic_analytics',
        ],
        price: 0, // Free trial
        duration: 30, // 30 days trial
        status: 'ACTIVE',
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        userId: user.id,
      },
    });

    return { user, license };
  });

  // Generate tokens
  const tokens = generateTokenPair(result.user);

  // Store hashed refresh token
  const hashedRefreshToken = await hashPassword(tokens.refreshToken);
  await prisma.user.update({
    where: { id: result.user.id },
    data: { refreshToken: hashedRefreshToken },
  });

  // Log activity
  await prisma.activityLog.create({
    data: {
      userId: result.user.id,
      action: 'LICENSE_USER_REGISTERED',
      resource: 'LICENSE',
      resourceId: result.license.id,
      details: { licenseName: result.license.name },
    },
  });

  return {
    success: true,
    message: 'User registered successfully!',
    user: result.user,
    license: result.license,
    tokens,
  };
};

/**
 * Login user
 */
const loginUser = async (email, password, ipAddress, userAgent) => {
  // Find user with company and license data
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      company: true,
      license: true,
    },
  });

  if (!user) {
    return res.status(400).json({
      success: false,
      message: 'Invalid email or password',
    });
  }

  if (!user.isActive) {
    return res.status(400).json({
      success: false,
      message: 'Your account has been deactivated. Please contact support.',
    });
  }

  // Compare password
  const isPasswordValid = await comparePassword(password, user.password);

  if (!isPasswordValid) {
    // Log failed login attempt
    await prisma.activityLog.create({
      data: {
        userId: user.id,
        action: 'LOGIN_FAILED',
        resource: 'AUTH',
        details: { reason: 'Invalid password' },
        ipAddress,
        userAgent,
      },
    });

    return {
      success: false,
      message: 'Invalid email or password',
    };
  }

  // Generate tokens
  const tokens = generateTokenPair(user);

  // Store hashed refresh token
  const hashedRefreshToken = await hashPassword(tokens.refreshToken);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      refreshToken: hashedRefreshToken,
      lastLogin: new Date(),
    },
  });

  // Log successful login
  await prisma.activityLog.create({
    data: {
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      resource: 'AUTH',
      details: { role: user.role },
      ipAddress,
      userAgent,
    },
  });

  const userData = {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    isActive: user.isActive,
    emailVerified: user.emailVerified,
    companyId: user.companyId,
    company: user.company,
    license: user.license,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
  };

  return {
    success: true,
    message: 'Login successful',
    user: userData,
    tokens,
  };
};

/**
 * Refresh access token
 */
const refreshAccessToken = asyncHandler(async (refreshToken) => {
  // Verify refresh token
  const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);

  // Find user
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId, isActive: true },
  });

  if (!user) {
    throw new Error('Invalid refresh token');
  }

  // Verify stored refresh token
  const isRefreshTokenValid = await comparePassword(
    refreshToken,
    user.refreshToken
  );

  if (!isRefreshTokenValid) {
    throw new Error('Invalid refresh token');
  }

  // Generate new token pair
  const tokens = generateTokenPair(user);

  // Store new hashed refresh token
  const hashedRefreshToken = await hashPassword(tokens.refreshToken);
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshToken: hashedRefreshToken },
  });

  return tokens;
});

/**
 * Logout user
 */
const logoutUser = asyncHandler(async (userId, ipAddress, userAgent) => {
  // Clear refresh token
  await prisma.user.update({
    where: { id: userId },
    data: { refreshToken: null },
  });

  // Log logout
  await prisma.activityLog.create({
    data: {
      userId,
      action: 'LOGOUT',
      resource: 'AUTH',
      ipAddress,
      userAgent,
    },
  });

  return { message: 'Logged out successfully' };
});

/**
 * Request password reset
 */
const requestPasswordReset = asyncHandler(async (email) => {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user) {
    // Don't reveal if email exists or not
    return {
      message: 'If the email exists, a password reset link has been sent.',
    };
  }

  // Generate reset token
  const resetToken = generateResetToken();
  const resetTokenExpiry = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  // Store reset token
  await prisma.user.update({
    where: { id: user.id },
    data: {
      resetToken,
      resetTokenExpiry,
    },
  });

  // Log password reset request
  await prisma.activityLog.create({
    data: {
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      resource: 'AUTH',
    },
  });

  // TODO: Send email with reset token
  // For now, return the token (remove this in production)
  return {
    message: 'Password reset link has been sent to your email.',
    resetToken: process.env.NODE_ENV === 'development' ? resetToken : undefined,
  };
});

/**
 * Reset password
 */
const resetPassword = asyncHandler(async (email, resetToken, newPassword) => {
  const user = await prisma.user.findUnique({
    where: { email },
  });

  if (!user || !user.resetToken || user.resetToken !== resetToken) {
    throw new Error('Invalid or expired reset token');
  }

  if (new Date() > user.resetTokenExpiry) {
    throw new Error('Reset token has expired');
  }

  // Hash new password
  const hashedPassword = await hashPassword(newPassword);

  // Update password and clear reset token
  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: hashedPassword,
      resetToken: null,
      resetTokenExpiry: null,
      refreshToken: null, // Invalidate existing sessions
    },
  });

  // Log password reset
  await prisma.activityLog.create({
    data: {
      userId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      resource: 'AUTH',
    },
  });

  return { message: 'Password has been reset successfully' };
});

/**
 * Change password
 */
const changePassword = asyncHandler(
  async (userId, currentPassword, newPassword) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Verify current password
    const isCurrentPasswordValid = await comparePassword(
      currentPassword,
      user.password
    );

    if (!isCurrentPasswordValid) {
      throw new Error('Current password is incorrect');
    }

    // Hash new password
    const hashedPassword = await hashPassword(newPassword);

    // Update password
    await prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        refreshToken: null, // Invalidate existing sessions
      },
    });

    // Log password change
    await prisma.activityLog.create({
      data: {
        userId,
        action: 'PASSWORD_CHANGED',
        resource: 'AUTH',
      },
    });

    return { message: 'Password has been changed successfully' };
  }
);

module.exports = {
  registerUser,
  registerCompany,
  registerLicenseUser,
  loginUser,
  refreshAccessToken,
  logoutUser,
  requestPasswordReset,
  resetPassword,
  changePassword,
};
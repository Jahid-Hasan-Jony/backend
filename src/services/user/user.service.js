const prisma = require('../../utils/prisma.utils');
const { hashPassword, comparePassword } = require('../../utils/password.utils');
const { asyncHandler } = require('../../middleware/errorHandler.middleware');

/**
 * Get all users (Platform Admin only)
 */
const getAllUsers = asyncHandler(async (filters = {}) => {
  const {
    role,
    isActive,
    emailVerified,
    companyId,
    page = 1,
    limit = 20,
    search,
    sortBy = 'createdAt',
    sortOrder = 'desc',
  } = filters;

  const skip = (page - 1) * limit;
  const take = parseInt(limit);

  // Build where clause
  const where = {};

  if (role) where.role = role;
  if (typeof isActive === 'boolean') where.isActive = isActive;
  if (typeof emailVerified === 'boolean') where.emailVerified = emailVerified;
  if (companyId) where.companyId = companyId;

  if (search) {
    where.OR = [
      { email: { contains: search, mode: 'insensitive' } },
      { firstName: { contains: search, mode: 'insensitive' } },
      { lastName: { contains: search, mode: 'insensitive' } },
    ];
  }

  // Build orderBy clause
  const orderBy = {};
  orderBy[sortBy] = sortOrder;

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy,
      include: {
        company: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        license: {
          select: {
            id: true,
            name: true,
            status: true,
            expiresAt: true,
          },
        },
        _count: {
          select: {
            enrollments: true,
            certificates: true,
            createdCourses: true,
          },
        },
      },
    }),
    prisma.user.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    users: users.map((user) => ({
      ...user,
      password: undefined, // Never return password
      refreshToken: undefined, // Never return refresh token
    })),
    pagination: {
      currentPage: parseInt(page),
      totalPages,
      totalItems: total,
      itemsPerPage: take,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
});

/**
 * Get user by ID
 */
const getUserById = asyncHandler(
  async (userId, requestingUserId, requestingUserRole) => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        company: true,
        license: true,
        enrollments: {
          include: {
            course: {
              select: {
                id: true,
                title: true,
                status: true,
              },
            },
          },
        },
        certificates: {
          include: {
            course: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
        createdCourses: {
          select: {
            id: true,
            title: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            enrollments: true,
            certificates: true,
            createdCourses: true,
            activityLogs: true,
          },
        },
      },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Check permissions
    if (
      requestingUserRole !== 'PLATFORM_ADMIN' &&
      requestingUserId !== userId
    ) {
      // Company admin can view their employees
      if (requestingUserRole === 'COMPANY_ADMIN' && user.companyId) {
        const company = await prisma.company.findFirst({
          where: {
            id: user.companyId,
            adminId: requestingUserId,
          },
        });

        if (!company) {
          throw new Error('Access denied');
        }
      } else {
        throw new Error('Access denied');
      }
    }

    // Remove sensitive fields
    const { password, refreshToken, resetToken, ...safeUser } = user;

    return safeUser;
  }
);

/**
 * Update user profile
 */
const updateUserProfile = asyncHandler(
  async (userId, updateData, requestingUserId, requestingUserRole) => {
    const {
      firstName,
      lastName,
      phone,
      avatar,
      // Only admins can update these fields
      role,
      isActive,
      emailVerified,
      companyId,
    } = updateData;

    // Check if user exists
    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!existingUser) {
      throw new Error('User not found');
    }

    // Check permissions
    const isOwnProfile = requestingUserId === userId;
    const isPlatformAdmin = requestingUserRole === 'PLATFORM_ADMIN';
    const isCompanyAdmin = requestingUserRole === 'COMPANY_ADMIN';

    if (!isOwnProfile && !isPlatformAdmin) {
      // Company admin can update their employees
      if (isCompanyAdmin && existingUser.companyId) {
        const company = await prisma.company.findFirst({
          where: {
            id: existingUser.companyId,
            adminId: requestingUserId,
          },
        });

        if (!company) {
          throw new Error('Access denied');
        }
      } else {
        throw new Error('Access denied');
      }
    }

    // Build update data
    const updateFields = {};

    // Fields that users can update for themselves
    if (firstName !== undefined) updateFields.firstName = firstName;
    if (lastName !== undefined) updateFields.lastName = lastName;
    if (phone !== undefined) updateFields.phone = phone;
    if (avatar !== undefined) updateFields.avatar = avatar;

    // Fields only admins can update
    if (isPlatformAdmin) {
      if (role !== undefined) updateFields.role = role;
      if (typeof isActive === 'boolean') updateFields.isActive = isActive;
      if (typeof emailVerified === 'boolean')
        updateFields.emailVerified = emailVerified;
      if (companyId !== undefined) updateFields.companyId = companyId;
    } else if (isCompanyAdmin && !isOwnProfile) {
      // Company admin can activate/deactivate employees
      if (typeof isActive === 'boolean') updateFields.isActive = isActive;
    }

    // Update user
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        ...updateFields,
        updatedAt: new Date(),
      },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            isActive: true,
          },
        },
        license: {
          select: {
            id: true,
            name: true,
            status: true,
            expiresAt: true,
          },
        },
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: requestingUserId,
        action: 'USER_UPDATED',
        resource: 'USER',
        resourceId: userId,
        details: {
          updatedFields: Object.keys(updateFields),
          isOwnProfile,
        },
      },
    });

    // Remove sensitive fields
    const { password, refreshToken, resetToken, ...safeUser } = updatedUser;

    return safeUser;
  }
);

/**
 * Delete user (soft delete)
 */
const deleteUser = asyncHandler(
  async (userId, requestingUserId, requestingUserRole) => {
    // Only platform admin can delete users
    if (requestingUserRole !== 'PLATFORM_ADMIN') {
      throw new Error('Access denied. Only platform admin can delete users.');
    }

    // Check if user exists
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Don't allow deleting yourself
    if (userId === requestingUserId) {
      throw new Error('Cannot delete your own account');
    }

    // Soft delete by deactivating the user
    const deletedUser = await prisma.user.update({
      where: { id: userId },
      data: {
        isActive: false,
        email: `deleted_${Date.now()}_${user.email}`, // Prevent email conflicts
        refreshToken: null,
      },
    });

    // Log activity
    await prisma.activityLog.create({
      data: {
        userId: requestingUserId,
        action: 'USER_DELETED',
        resource: 'USER',
        resourceId: userId,
        details: {
          deletedEmail: user.email,
        },
      },
    });

    return { message: 'User has been deactivated successfully' };
  }
);

/**
 * Get user activity logs
 */
const getUserActivityLogs = asyncHandler(
  async (userId, requestingUserId, requestingUserRole, filters = {}) => {
    // Check permissions
    const canViewLogs =
      requestingUserRole === 'PLATFORM_ADMIN' || requestingUserId === userId;

    if (!canViewLogs) {
      throw new Error('Access denied');
    }

    const {
      action,
      resource,
      page = 1,
      limit = 50,
      startDate,
      endDate,
    } = filters;

    const skip = (page - 1) * limit;
    const take = parseInt(limit);

    // Build where clause
    const where = { userId };

    if (action) where.action = action;
    if (resource) where.resource = resource;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.activityLog.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      logs,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalItems: total,
        itemsPerPage: take,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    };
  }
);

/**
 * Get user statistics
 */
const getUserStatistics = asyncHandler(
  async (userId, requestingUserId, requestingUserRole) => {
    // Check permissions
    const canViewStats =
      requestingUserRole === 'PLATFORM_ADMIN' || requestingUserId === userId;

    if (!canViewStats) {
      throw new Error('Access denied');
    }

    const [enrollmentStats, certificateStats, courseStats, activityStats] =
      await Promise.all([
        // Enrollment statistics
        prisma.courseEnrollment.groupBy({
          by: ['status'],
          where: { userId },
          _count: { status: true },
        }),

        // Certificate statistics
        prisma.certificate.groupBy({
          by: ['status'],
          where: { userId },
          _count: { status: true },
        }),

        // Course creation statistics (if applicable)
        prisma.course.groupBy({
          by: ['status'],
          where: { creatorId: userId },
          _count: { status: true },
        }),

        // Recent activity count
        prisma.activityLog.count({
          where: {
            userId,
            createdAt: {
              gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Last 30 days
            },
          },
        }),
      ]);

    return {
      enrollments: enrollmentStats.reduce((acc, stat) => {
        acc[stat.status] = stat._count.status;
        return acc;
      }, {}),
      certificates: certificateStats.reduce((acc, stat) => {
        acc[stat.status] = stat._count.status;
        return acc;
      }, {}),
      courses: courseStats.reduce((acc, stat) => {
        acc[stat.status] = stat._count.status;
        return acc;
      }, {}),
      recentActivity: activityStats,
    };
  }
);

/**
 * Search users
 */
const searchUsers = asyncHandler(
  async (query, requestingUserRole, companyId = null) => {
    if (!query || query.trim().length < 2) {
      throw new Error('Search query must be at least 2 characters long');
    }

    const searchTerm = query.trim();

    // Build where clause based on user role
    const where = {
      isActive: true,
      OR: [
        { email: { contains: searchTerm, mode: 'insensitive' } },
        { firstName: { contains: searchTerm, mode: 'insensitive' } },
        { lastName: { contains: searchTerm, mode: 'insensitive' } },
      ],
    };

    // Restrict search scope based on user role
    if (requestingUserRole === 'COMPANY_ADMIN' && companyId) {
      where.companyId = companyId;
    } else if (requestingUserRole === 'COMPANY_EMPLOYEE' && companyId) {
      where.companyId = companyId;
    } else if (requestingUserRole !== 'PLATFORM_ADMIN') {
      // Private users and license users can only search public information
      where.emailVerified = true;
    }

    const users = await prisma.user.findMany({
      where,
      take: 20, // Limit search results
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        avatar: true,
        company: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    });

    return users;
  }
);

module.exports = {
  getAllUsers,
  getUserById,
  updateUserProfile,
  deleteUser,
  getUserActivityLogs,
  getUserStatistics,
  searchUsers,
};
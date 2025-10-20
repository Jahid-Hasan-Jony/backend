const userService = require('../../services/user/user.service');
const { asyncHandler } = require('../../middleware/errorHandler.middleware');
const prisma = require('../../utils/prisma.utils');

/**
 * Get all users (Platform Admin only)
 */
const getAllUsers = asyncHandler(async (req, res) => {
  const filters = {
    role: req.query.role,
    isActive:
      req.query.isActive === 'true'
        ? true
        : req.query.isActive === 'false'
        ? false
        : undefined,
    emailVerified:
      req.query.emailVerified === 'true'
        ? true
        : req.query.emailVerified === 'false'
        ? false
        : undefined,
    companyId: req.query.companyId,
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 20,
    search: req.query.search,
    sortBy: req.query.sortBy || 'createdAt',
    sortOrder: req.query.sortOrder || 'desc',
  };

  const result = await userService.getAllUsers(filters);

  res.status(200).json({
    success: true,
    message: 'Users retrieved successfully',
    data: result,
  });
});

/**
 * Get user by ID
 */
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const user = await userService.getUserById(
    id,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    message: 'User retrieved successfully',
    data: { user },
  });
});

/**
 * Update user profile
 */
const updateUserProfile = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const updatedUser = await userService.updateUserProfile(
    id,
    updateData,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    message: 'User profile updated successfully',
    data: { user: updatedUser },
  });
});

/**
 * Update current user's profile
 */
const updateMyProfile = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const updateData = req.body;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const updatedUser = await userService.updateUserProfile(
    userId,
    updateData,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user: updatedUser },
  });
});

/**
 * Delete user
 */
const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const result = await userService.deleteUser(
    id,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    ...result,
  });
});

/**
 * Get user activity logs
 */
const getUserActivityLogs = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const filters = {
    action: req.query.action,
    resource: req.query.resource,
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 50,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  };

  const result = await userService.getUserActivityLogs(
    id,
    requestingUserId,
    requestingUserRole,
    filters
  );

  res.status(200).json({
    success: true,
    message: 'Activity logs retrieved successfully',
    data: result,
  });
});

/**
 * Get current user's activity logs
 */
const getMyActivityLogs = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const filters = {
    action: req.query.action,
    resource: req.query.resource,
    page: parseInt(req.query.page) || 1,
    limit: parseInt(req.query.limit) || 50,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  };

  const result = await userService.getUserActivityLogs(
    userId,
    requestingUserId,
    requestingUserRole,
    filters
  );

  res.status(200).json({
    success: true,
    message: 'Your activity logs retrieved successfully',
    data: result,
  });
});

/**
 * Get user statistics
 */
const getUserStatistics = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const statistics = await userService.getUserStatistics(
    id,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    message: 'User statistics retrieved successfully',
    data: { statistics },
  });
});

/**
 * Get current user's statistics
 */
const getMyStatistics = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const requestingUserId = req.user.id;
  const requestingUserRole = req.user.role;

  const statistics = await userService.getUserStatistics(
    userId,
    requestingUserId,
    requestingUserRole
  );

  res.status(200).json({
    success: true,
    message: 'Your statistics retrieved successfully',
    data: { statistics },
  });
});

/**
 * Search users
 */
const searchUsers = asyncHandler(async (req, res) => {
  const { q: query } = req.query;
  const requestingUserRole = req.user.role;
  const companyId = req.user.companyId;

  if (!query) {
    return res.status(400).json({
      success: false,
      error: 'Bad Request',
      message: 'Search query is required',
    });
  }

  const users = await userService.searchUsers(
    query,
    requestingUserRole,
    companyId
  );

  res.status(200).json({
    success: true,
    message: 'Search completed successfully',
    data: { users, query },
  });
});

/**
 * Get user dashboard data
 */
const getUserDashboard = asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const userRole = req.user.role;

  // Get basic user info with counts
  const user = await userService.getUserById(userId, userId, userRole);
  const statistics = await userService.getUserStatistics(
    userId,
    userId,
    userRole
  );

  // Get recent activity
  const recentActivity = await userService.getUserActivityLogs(
    userId,
    userId,
    userRole,
    { page: 1, limit: 10 }
  );

  res.status(200).json({
    success: true,
    message: 'Dashboard data retrieved successfully',
    data: {
      user,
      statistics,
      recentActivity: recentActivity.logs,
    },
  });
});

/**
 * Get users summary (for admin dashboard)
 */
const getUsersSummary = asyncHandler(async (req, res) => {
  // Only platform admin can access this endpoint
  if (req.user.role !== 'PLATFORM_ADMIN') {
    return res.status(403).json({
      success: false,
      error: 'Forbidden',
      message: 'Access denied. Platform admin only.',
    });
  }

  const [
    totalUsers,
    activeUsers,
    inactiveUsers,
    verifiedUsers,
    unverifiedUsers,
    roleDistribution,
    recentRegistrations,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.user.count({ where: { emailVerified: true } }),
    prisma.user.count({ where: { emailVerified: false } }),
    prisma.user.groupBy({
      by: ['role'],
      _count: { role: true },
    }),
    prisma.user.count({
      where: {
        createdAt: {
          gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
        },
      },
    }),
  ]);

  res.status(200).json({
    success: true,
    message: 'Users summary retrieved successfully',
    data: {
      summary: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        verified: verifiedUsers,
        unverified: unverifiedUsers,
        recentRegistrations,
      },
      roleDistribution: roleDistribution.reduce((acc, item) => {
        acc[item.role] = item._count.role;
        return acc;
      }, {}),
    },
  });
});

module.exports = {
  getAllUsers,
  getUserById,
  updateUserProfile,
  updateMyProfile,
  deleteUser,
  getUserActivityLogs,
  getMyActivityLogs,
  getUserStatistics,
  getMyStatistics,
  searchUsers,
  getUserDashboard,
  getUsersSummary,
};
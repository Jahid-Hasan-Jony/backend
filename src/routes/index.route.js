const express = require('express');

const authRoutes = require('./auth/auth.routes');
const userRoutes = require('./user/user.routes');


const router = express.Router();
// API routes
router.use('/auth', authRoutes);
router.use('/users', userRoutes);

module.exports = router;
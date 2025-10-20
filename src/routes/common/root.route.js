const express = require('express');
const config = require('../../config');

const router = express.Router();

// Only respond to exact root path GET requests
router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to LMS Management API',
    author: {
      name: 'Nayem Islam',
      email: 'inaeem707@gmail.com',
      phone: '+8801777-941513',
      github: 'https://github.com/Nayem707',
      country: 'Bangladesh',
    },
    description: 'A production-ready API for Learning Management System (LMS)',
    license: 'MTI',
    data: {
      name: 'LMS Management API',
      version: config.server.apiVersion,
      environment: config.server.env,
      health: '/health',
      documentation: `/api/${config.server.apiVersion}/docs`,
      status: `/api/${config.server.apiVersion}/status`,
    },
  });
});

module.exports = router;
const express = require('express');
const config = require('../../config');

const router = express.Router();

// Health check endpoint - only responds to GET /health
router.get('/', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    environment: config.server.env,
    docs: {
      json: `${req.protocol}://${req.get('host')}/api/${
        config.server.apiVersion
      }/docs`,
      html: `${req.protocol}://${req.get('host')}/api/${
        config.server.apiVersion
      }/docs?format=html`,
    },
  });
});

module.exports = router;
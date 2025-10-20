const config = require('../config');

// Build allowed origins
const allowedOrigins = [config.cors.frontendUrl].filter(Boolean);

const corsOptions = {
  origin: (origin, callback) => {
    // Postman or server requests
    if (!origin) return callback(null, true);
    if (config.server.env === 'development') {
      // Dev: allowed all
      callback(null, true);
    } else if (allowedOrigins.includes(origin)) {
      // Prod: allow only whitelisted
      callback(null, true);
    } else {
      console.warn(`Blocked by CORS: ${origin}`);
      callback(new Error('CORS_NOT_ALLOWED'));
    }
  },
};

module.exports = corsOptions;
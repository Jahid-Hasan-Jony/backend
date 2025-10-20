const config = require('./config');
const express = require('express');

const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');

const limiter = require('./utils/limiter.utils');
const corsOptions = require('./utils/corsOptions.utils');

const apiRoutes = require('./routes/index.routes');
const healthRoutes = require('./routes/common/health.route');
const rootRoutes = require('./routes/common/root.route');

const {
  errorHandler,
  notFound,
} = require('./middleware/errorHandler.middleware');

// ---------------------
// Initialize Express app
// ---------------------
const app = express();

// ---------------------
// Configurations
// ---------------------
const port = config.server.port || 3000;
const ver = config.server.apiVersion || 'v1';
const env = config.server.env || 'development';

// ---------------------
// Security middleware
//---------------------
app.use(helmet());

// ---------------------
// Rate limiting middleware
// ---------------------
app.use(limiter.generalLimiter);

// ---------------------
// CORS configuration
// ---------------------
app.use(cors(corsOptions));

// ---------------------
// Compression middleware
// ---------------------
app.use(compression());

// ---------------------
// Logging middleware
// ---------------------
if (env !== 'test') {
  // Use 'dev' format for development, 'combined' for production, skip logging in test
  const format = env === 'development' ? 'dev' : 'combined';
  app.use(morgan(format));
}

// ---------------------
// Body parsing middleware
// ---------------------
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ---------------------
// Root endpoint
// ---------------------
app.use('/', rootRoutes);

// ---------------------
// Base API
// ---------------------
const API_PREFIX = `/api/${ver}`;
app.use(`${API_PREFIX}`, apiRoutes);

// ---------------------
// Health check endpoint
// ---------------------
app.use('/health', healthRoutes);

// ---------------------
// 404 handler
// ---------------------
app.use('*', notFound);

// ---------------------
// Error handling middleware (must be last)
// ---------------------
app.use(errorHandler);

// ---------------------
// Start server
// ---------------------
const server = app.listen(port, () => {
  console.log(`📊 Environment: ${env}`);
  console.log(`🚀 LMS Backend Server running on port ${port}`);
  console.log(`🔗 Health check: http://localhost:${port}/health`);
});

// ---------------------
// Graceful shutdown
// ---------------------
async function shutdown() {
  server.close(async () => {
    // await prisma.$disconnect();
    // await mongoose.disconnect();
    console.log('Process terminated');
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

module.exports = app;
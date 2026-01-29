import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import guruRoutes from './routes/guru.routes.js';
import googleRoutes from './routes/google.routes.js';
import sharepointRoutes from './routes/sharepoint.routes.js';

const app = express();

// Middleware
app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/guru', guruRoutes);
app.use('/api/google', googleRoutes);
app.use('/api/sharepoint', sharepointRoutes);

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(config.port, () => {
  console.log('');
  console.log('🚀 Multi-Provider Import Backend Server');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`📡 Server running on: http://localhost:${config.port}`);
  console.log(`🌐 Frontend URL: ${config.frontendUrl}`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  console.log('📋 Available endpoints:');
  console.log('  GET  /health');
  console.log('  GET  /api/auth/providers');
  console.log('  GET  /api/auth/:provider/login');
  console.log('  GET  /api/auth/:provider/callback');
  console.log('  GET  /api/auth/:provider/status');
  console.log('  POST /api/auth/:provider/logout');
  console.log('');
  console.log('  GET  /api/:provider/root');
  console.log('  GET  /api/:provider/nodes/:id/children');
  console.log('  GET  /api/:provider/search?q=...');
  console.log('');
  console.log('📦 Supported providers: Guru, Google Drive, SharePoint');
  console.log('');
});

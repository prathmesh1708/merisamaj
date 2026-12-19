const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const mongoose = require('mongoose');
const config = require('./config/config');
const connectDB = require('./config/db');
const { errorHandler } = require('./middleware/errorMiddleware');
const rootRouter = require('./routes/index');
const cookieParser = require('cookie-parser');
const path = require('path');
const matrimonialSocket = require('./services/matrimonialSocket');
const { chatSocketService } = require('./services/chatSocketService');
const { setIO } = require('./services/socketRegistry');

// Load optional security middlewares with try-catch fallbacks to prevent crashes
let helmet;
try {
  helmet = require('helmet');
} catch (e) {
  console.warn('helmet package not loaded - run npm install to activate');
}

let mongoSanitize;
try {
  mongoSanitize = require('express-mongo-sanitize');
} catch (e) {
  console.warn('express-mongo-sanitize package not loaded - run npm install to activate');
}

let rateLimit;
try {
  rateLimit = require('express-rate-limit');
} catch (e) {
  console.warn('express-rate-limit package not loaded - run npm install to activate');
}

const { initEventReminderRunner } = require('./services/eventReminderRunner');
const { startNotificationScheduler } = require('./services/notificationScheduler');

const app = express();

// Behind nginx: use the real client IP (X-Forwarded-For) for rate limits and logs.
app.set('trust proxy', 1);

// When several backend processes run, only the primary runs the timed background jobs.
const IS_PRIMARY = process.env.IS_PRIMARY !== '0';

// Connect to Database
connectDB().then(() => {
  const runRewardJobs = async () => {
    if (mongoose.connection.readyState !== 1) return;
    try {
      const rewards = require('./services/referralService');
      await rewards.reconcilePendingCredits();
      await rewards.processDueRewardSchedules();
      await require('./services/subscriptionReservationService').releaseExpiredReservations();
    } catch (error) { console.error('[RewardScheduler]', error.message); }
  };
  if (IS_PRIMARY) {
    runRewardJobs();
    const rewardTimer = setInterval(runRewardJobs, 60 * 60 * 1000);
    rewardTimer.unref?.();
  }
}).catch(error => console.error('[RewardScheduler] database unavailable:', error.message));

// Initialize Event Reminder Scheduled Task
if (IS_PRIMARY) initEventReminderRunner();

// Mark elections Completed once their voting time has ended
if (IS_PRIMARY) require('./utils/electionAdmin').startElectionStatusRunner();

// Global Middlewares
const rawAllowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map(url => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalizedOrigin = origin.replace(/\/+$/, '');

  if (rawAllowedOrigins.includes(normalizedOrigin)) return true;
  if (process.env.NODE_ENV === 'development') return true;
  if (/^http:\/\/localhost(:\d+)?$/.test(normalizedOrigin)) return true;
  if (/^http:\/\/127\.0\.0\.1(:\d+)?$/.test(normalizedOrigin)) return true;
  if (/^https:\/\/([a-zA-Z0-9_-]+\.)*vercel\.app$/.test(normalizedOrigin)) return true;
  if (/^https?:\/\/([a-zA-Z0-9_-]+\.)*merisamaj\.com$/.test(normalizedOrigin)) return true;

  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS Policy Violation: Origin ${origin} not allowed.`), false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-refresh-token', 'Accept']
}));

if (helmet) {
  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false
  }));
}

if (mongoSanitize) {
  app.use(mongoSanitize());
}

if (rateLimit && process.env.NODE_ENV === 'production') {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 2000,
    message: { status: 'error', message: 'Too many requests from this IP, please try again after 15 minutes' },
    standardHeaders: true,
    legacyHeaders: false
  });
  app.use('/api', limiter);
}
app.use(express.json({ limit: '50mb', verify: (req, res, buf) => { if (req.originalUrl && req.originalUrl.includes('/webhooks/')) req.rawBody = buf; } }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cookieParser());
app.use('/uploads', (req, res, next) => {
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static(path.join(__dirname, '../uploads')));

// Root API Router
app.use('/api/v1', rootRouter);

// Short alias without /v1 for mobile apps: /api/auth/fcm-token
{
  const { protect } = require('./middleware/authMiddleware');
  const notifCtrl = require('./controllers/notificationController');
  app.get('/api/auth/fcm-token', notifCtrl.getPushTokenEndpointStatus);
  app.post('/api/auth/fcm-token', protect, notifCtrl.registerPushToken);
  app.delete('/api/auth/fcm-token', protect, notifCtrl.unregisterPushToken);
}

// 404 Route handler
app.use('*', (req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Can't find ${req.originalUrl} on this server!`
  });
});

// Global Error Handling Middleware
app.use(errorHandler);

// ─── Socket.io Setup ─────────────────────────────────────────────────────────
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Socket.io CORS Policy Violation: Origin ${origin} not allowed.`), false);
    },
    credentials: true,
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling']
});

// Several backend processes share socket events through Redis (set REDIS_URL to enable)
if (process.env.REDIS_URL) {
  try {
    const { createAdapter } = require('@socket.io/redis-adapter');
    const { createClient } = require('redis');
    const pub = createClient({ url: process.env.REDIS_URL });
    const sub = pub.duplicate();
    pub.on('error', (e) => console.error('[Redis pub]', e.message));
    sub.on('error', (e) => console.error('[Redis sub]', e.message));
    Promise.all([pub.connect(), sub.connect()]).then(() => {
      io.adapter(createAdapter(pub, sub));
      console.log('[Socket.io] Redis adapter enabled.');
    }).catch((e) => console.error('[Socket.io] Redis adapter failed:', e.message));
  } catch (e) { console.error('[Socket.io] Redis adapter unavailable:', e.message); }
}

// Every socket must carry a valid login token; it decides who the socket is
io.use(require('./middleware/socketAuth'));

// Register socket handlers
matrimonialSocket(io);       // Handles matrimonial:* events (backward compat)
chatSocketService(io);       // Handles chat:* events (member, group, community, support)
setIO(io);                   // Store io in registry for service-layer access
if (IS_PRIMARY) startNotificationScheduler(io); // Start scheduled alert processor

// Attach io to app for access in controllers
app.set('io', io);
console.log('[Socket.io] Both matrimonialSocket and chatSocketService registered.');

module.exports = { app, httpServer };

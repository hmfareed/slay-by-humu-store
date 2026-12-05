const dns = require('dns');
try {
  dns.setDefaultResultOrder('ipv4first');
} catch (e) {}

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const userRoutes = require('./routes/userRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes')
const addressRoutes = require('./routes/addressRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const adminRoutes = require('./routes/adminRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reviewRoutes = require('./routes/reviewRoutes');
const paystackRoutes = require('./routes/paystackRoutes');
const app = express();

// Behind Render's proxy: use the client IP from X-Forwarded-For (needed for rate limiting)
app.set('trust proxy', 1);

// Middleware
app.use(cors({
  origin: [
    /^http:\/\/localhost:\d+$/,
    'http://localhost:3000',
    'http://localhost:3001',
    'https://my-ecommerce-frontend-omega.vercel.app',
    /fareeds-projects.*\.vercel\.app$/,
    /my-ecommerce-frontend.*\.vercel\.app$/,
    /\.vercel\.app$/
  ],
  credentials: true
}));

// Paystack webhook MUST be registered before express.json() to receive raw body
app.use('/api/payments/webhook', require('./routes/paystackRoutes'));

app.use(express.json());

// Routes
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/payments', paystackRoutes);


// Test & health check routes
app.get('/', (req, res) => {
  res.send('E-commerce Backend is Running! 🚀');
});

app.get('/api', (req, res) => {
  res.json({ status: 'ok', message: 'E-commerce API is running 🚀' });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: [
      /^http:\/\/localhost:\d+$/,
      'http://localhost:3000',
      'http://localhost:3001',
      'https://my-ecommerce-frontend-omega.vercel.app',
      /\.vercel\.app$/
    ],
    credentials: true
  }
});

// Make io accessible globally
app.set('io', io);

// Only authenticated users may open a socket. The client sends its JWT in the
// handshake (`auth.token`); the room is taken from the verified token, never
// from anything the client claims, so users only receive their own notifications.
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token || typeof token !== 'string') {
    return next(new Error('Not authorized'));
  }
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) return next(new Error('Not authorized'));
    socket.userId = String(decoded.id);
    next();
  } catch (err) {
    next(new Error('Not authorized'));
  }
});

io.on('connection', (socket) => {
  console.log(`🔗 Socket connected: ${socket.id}`);

  socket.join(socket.userId);
  console.log(`👤 User joined room: ${socket.userId}`);

  socket.on('disconnect', () => {
    console.log(`🔗 Socket disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`✅ Server running on http://localhost:${PORT}`);

    // Keep-alive: ping self every 14 minutes to prevent Render free tier sleep
    if (process.env.NODE_ENV === 'production') {
      const RENDER_URL = 'https://slay-by-humu-store.onrender.com';
      setInterval(async () => {
        try {
          const res = await fetch(RENDER_URL);
          console.log(`🏓 Keep-alive ping: ${res.status}`);
        } catch (err) {
          console.log('🏓 Keep-alive ping failed:', err.message);
        }
      }, 14 * 60 * 1000); // Every 14 minutes
      console.log('🏓 Keep-alive pinger started (every 14 min)');
    }
  });
};

startServer();
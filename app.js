const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const api = require('./routes/api');

module.exports = function createApp(store) {
  const app = express();
  const production = process.env.NODE_ENV === 'production';

  if (production) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(express.json({ limit: '16kb' }));

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.use('/api', session({
    name: 'campus_gear_session',
    secret: process.env.SESSION_SECRET,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: production,
      sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000
    }
  }));

  app.use('/api', api);

  app.use((req, res) => {
    res.status(404).json({ message: 'Page not found.' });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);

    if (error.name === 'ValidationError') {
      return res.status(400).json({
        message: Object.values(error.errors).map(issue => issue.message).join(' ')
      });
    }

    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ message: 'Invalid request body.' });
    }

    console.error('Request failed:', error.name);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  });

  return app;
};
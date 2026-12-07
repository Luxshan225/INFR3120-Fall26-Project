const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/user');
const { Listing, categories } = require('../models/listing');

const router = express.Router();

const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many account attempts. Try again in 15 minutes.' }
});

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res)).catch(next);
  };
}

function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ message: 'Please log in first.' });
  }
  next();
}

router.param('id', (req, res, next, id) => {
  if (!/^[a-f0-9]{24}$/i.test(id)) {
    return res.status(404).json({ message: 'Listing not found.' });
  }
  next();
});

// Write requests must come in as JSON, including logout and delete.
router.use((req, res, next) => {
  if (['POST', 'PATCH', 'DELETE'].includes(req.method) &&
      !req.is('application/json')) {
    return res.status(415).json({ message: 'Send an application/json request.' });
  }
  next();
});

function credentials(body) {
  return {
    email: typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '',
    password: typeof body?.password === 'string' ? body.password : ''
  };
}

function listingFields(body) {
  const fields = {};

  for (const key of ['name', 'category', 'pickup', 'description']) {
    const value = body?.[key];
    fields[key] = typeof value === 'string' ? value.trim() : '';
  }

  return fields;
}

function listingResponse(listing, userId) {
  return {
    _id: listing._id.toString(),
    name: listing.name,
    category: listing.category,
    pickup: listing.pickup,
    description: listing.description,
    canManage: Boolean(userId && listing.owner?.toString() === userId)
  };
}

router.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

router.get('/session', (req, res) => {
  res.json({ email: req.session.email || null });
});

router.post('/register', accountLimiter, asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({
      message: 'Enter a valid email and a password of at least 8 characters and at most 72 UTF-8 bytes.'
    });
  }

  try {
    await User.create({ email, passwordHash: await bcrypt.hash(password, 12) });
    res.status(201).json({ message: 'Account created. You can now log in.' });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'An account already uses that email.' });
    }
    throw error;
  }
}));

router.post('/login', accountLimiter, asyncRoute(async (req, res) => {
  const { email, password } = credentials(req.body);
  const invalidCredentials = { message: 'Incorrect email or password.' };

  if (!email || email.length > 254 || !password ||
      Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(401).json(invalidCredentials);
  }

  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json(invalidCredentials);
  }

  await new Promise((resolve, reject) => {
    req.session.regenerate(error => error ? reject(error) : resolve());
  });

  req.session.userId = user.id;
  req.session.email = user.email;

  await new Promise((resolve, reject) => {
    req.session.save(error => error ? reject(error) : resolve());
  });

  res.json({ email: user.email });
}));

router.post('/logout', (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('campus_gear_session', { path: '/' });
    res.status(204).end();
  });
});

router.get('/categories', (req, res) => {
  res.json(categories);
});

router.get('/listings', asyncRoute(async (req, res) => {
  const listings = await Listing.find().sort({ createdAt: -1 }).lean();
  res.json(listings.map(item => listingResponse(item, req.session.userId)));
}));

router.get('/listings/:id', requireLogin, asyncRoute(async (req, res) => {
  const listing = await Listing.findOne({
    _id: req.params.id,
    owner: req.session.userId
  });

  if (!listing) return res.status(404).json({ message: 'Listing not found.' });
  res.json(listingResponse(listing, req.session.userId));
}));

router.post('/listings', requireLogin, asyncRoute(async (req, res) => {
  const listing = await Listing.create({
    ...listingFields(req.body),
    owner: req.session.userId
  });

  res.status(201).json(listingResponse(listing, req.session.userId));
}));

router.patch('/listings/:id', requireLogin, asyncRoute(async (req, res) => {
  const listing = await Listing.findOneAndUpdate(
    { _id: req.params.id, owner: req.session.userId },
    { $set: listingFields(req.body) },
    { new: true, runValidators: true }
  );

  if (!listing) return res.status(404).json({ message: 'Listing not found.' });
  res.json(listingResponse(listing, req.session.userId));
}));

router.delete('/listings/:id', requireLogin, asyncRoute(async (req, res) => {
  const listing = await Listing.findOneAndDelete({
    _id: req.params.id,
    owner: req.session.userId
  });

  if (!listing) return res.status(404).json({ message: 'Listing not found.' });
  res.status(204).end();
}));

module.exports = router;
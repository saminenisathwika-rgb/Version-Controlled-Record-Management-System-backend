const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { ROLES } = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  });

const userPayload = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const role = (req.body.role || 'VIEWER').toString().toUpperCase();

  if (!name || !email || !password) throw new AppError('name, email and password are required', 400);
  if (password.length < 6) throw new AppError('Password must be at least 6 characters', 400);
  if (!ROLES.includes(role)) throw new AppError(`role must be one of: ${ROLES.join(', ')}`, 400);

  const exists = await User.findOne({ email: email.toLowerCase() });
  if (exists) throw new AppError('Email already registered', 409);

  const user = await User.create({ name, email, password, role });
  res.status(201).json({ success: true, token: signToken(user), user: userPayload(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new AppError('email and password are required', 400);

  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (!user || !(await user.comparePassword(password))) throw new AppError('Invalid email or password', 401);

  res.json({ success: true, token: signToken(user), user: userPayload(user) });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: userPayload(req.user) });
});

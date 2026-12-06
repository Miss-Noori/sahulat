const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const signToken = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: '7d',
  });

const formatUser = (user) => ({
  id: user._id,
  customer_id: user.customer_id,
  full_name: user.full_name,
  email: user.email,
  phone: user.phone,
  area: user.area,
  city: user.city,
  preferred_language: user.preferred_language,
  role: user.role,
  walletBalance: user.walletBalance,
});

exports.register = async (req, res) => {
  try {
    const {
      full_name,
      email,
      password,
      phone,
      area,
      city,
      preferred_language,
      role = 'customer',
      inviteCode,
    } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ message: 'full_name, email, and password are required' });
    }

    if (!['customer', 'provider', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }

    if (role === 'admin' && inviteCode !== process.env.ADMIN_INVITE_CODE) {
      return res.status(403).json({ message: 'Valid admin invite code required' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const customer_id = `C${Date.now().toString().slice(-6)}`;

    const user = await User.create({
      customer_id,
      full_name,
      email: email.toLowerCase(),
      password: hashedPassword,
      phone,
      area,
      city,
      preferred_language,
      role,
    });

    res.status(201).json({ token: signToken(user), user: formatUser(user) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    res.json({ token: signToken(user), user: formatUser(user) });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getMe = async (req, res) => {
  res.json({ user: formatUser(req.user) });
};
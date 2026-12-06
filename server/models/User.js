const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    customer_id: { type: String, unique: true, sparse: true, index: true },
    full_name: { type: String, required: true, trim: true },
    gender: { type: String, enum: ['F', 'M', 'Other'], default: 'Other' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    phone: { type: String, trim: true },
    area: { type: String, trim: true },
    city: { type: String, trim: true, default: 'Karachi' },
    preferred_language: {
      type: String,
      enum: ['English', 'Urdu', 'Roman Urdu'],
      default: 'English',
    },
    role: {
      type: String,
      enum: ['customer', 'provider', 'admin'],
      default: 'customer',
    },
    walletBalance: { type: Number, default: 15000, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
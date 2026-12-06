const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    payment_id: { type: String, required: true, unique: true, index: true },
    booking_id: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    method: {
      type: String,
      required: true,
      enum: ['Wallet', 'Card', 'JazzCash', 'EasyPaisa', 'Cash on Service'],
      default: 'Wallet',
    },
    amount_pkr: { type: Number, required: true, min: 0 },
    paid_at: { type: Date, default: Date.now },
    is_flagged_fraud: { type: Number, enum: [0, 1], default: 0 },
    idempotencyKey: { type: String, unique: true, sparse: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
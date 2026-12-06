const mongoose = require('mongoose');

const BOOKING_STATUSES = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    changedAt: { type: Date, default: Date.now, immutable: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, default: '' },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    booking_id: { type: String, required: true, unique: true, index: true },
    trackingNumber: { type: String, required: true, unique: true, index: true },
    customer_id: { type: String, required: true, index: true },
    provider_id: { type: String, index: true },
    service_id: { type: String, required: true, index: true },
    area: { type: String, required: true, trim: true },
    booked_at: { type: Date, default: Date.now },
    scheduled_for: { type: Date, required: true },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Requested',
    },
    quoted_price_pkr: { type: Number, required: true, min: 0 },
    channel: { type: String, default: 'App' },
    isPaid: { type: Boolean, default: false },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.BOOKING_STATUSES = BOOKING_STATUSES;
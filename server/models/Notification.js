const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: ['new_job', 'booking_status', 'payment', 'provider_verification'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    booking_id: { type: String, default: '' },
    trackingNumber: { type: String, default: '' },
    read: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);